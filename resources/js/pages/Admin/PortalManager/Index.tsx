import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Calendar,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Eye,
    EyeOff,
    Globe,
    HelpCircle,
    Image as ImageIcon,
    Images,
    LayoutTemplate,
    ListOrdered,
    MapPin,
    Megaphone,
    Palette,
    Pencil,
    Plus,
    Save,
    Search,
    SlidersHorizontal,
    Sparkles,
    Star,
    Trash2,
    Type,
    Upload,
    Wand2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { HeroSlideTemplateModal } from '../../../components/adminty/HeroSlideTemplateModal';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { PortalBannerTemplateModal } from '../../../components/adminty/PortalBannerTemplateModal';
import { PortalSpotlightCmsTab } from '../../../components/adminty/PortalSpotlightCmsTab';
import { BannerVisualHeader } from '../../../components/portal/BannerVisualHeader';
import { HeroSlideVisualBackground } from '../../../components/portal/HeroSlideVisualBackground';
import { AppModal } from '../../../components/ui/AppModal';
import { WhatsAppIcon } from '../../../components/ui/BrandIcons';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { NumericInput } from '../../../components/ui/NumericInput';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';
import { readUrlEnumParam, useLastViewQuerySync } from '../../../hooks/useLastViewQuery';
import { useDateFormat } from '../../../lib/datetime';
import {
    HERO_SLIDE_THEME_LIST,
    HERO_SLIDE_THEME_OPTIONS,
    resolveHeroSlideTheme,
} from '../../../lib/heroSlideTemplates';
import type { HeroSlideTemplateItem } from '../../../lib/heroSlideTemplates';
import {
    BANNER_ACCENT_LIST,
    BANNER_ACCENT_THEME_OPTIONS,
    resolveBannerAccentTheme,
} from '../../../lib/portalBannerTemplates';
import type { PortalBannerTemplateItem } from '../../../lib/portalBannerTemplates';
import { PortalCustomFontStyle } from '../../../components/portal/PortalCustomFontStyle';
import { PortalMapCmsTab } from '../../../components/portal/PortalMapCmsTab';
import { PortalSeoCmsTab } from '../../../components/portal/PortalSeoCmsTab';
import {
    PORTAL_BODY_SIZE_OPTIONS,
    PORTAL_FONT_OPTIONS,
    PORTAL_FONT_PRESETS,
    PORTAL_HEADING_FONT_OPTIONS,
    PORTAL_HEADING_SCALE_OPTIONS,
    PORTAL_HEADING_WEIGHT_OPTIONS,
    PORTAL_LETTER_SPACING_OPTIONS,
    PORTAL_LINE_HEIGHT_OPTIONS,
    getPortalTypographyStyle,
} from '../../../lib/portalTheme';
import type { PortalMapData, PortalSeoData, PortalTypographyData, SharedProps } from '../../../types/spmb';
import type {
    PortalBannerItem,
    PortalContentData,
    PortalFaqItem,
    PortalFeaturedProgramItem,
    PortalFeaturedProgramsData,
    PortalFlowStep,
    PortalHeroAltCardData,
    PortalHighlight,
    PortalSlideItem,
    PortalSocialLink,
    PortalSpotlightData,
    PortalSpotlightPeriod,
    PortalTimelineItem,
} from '../../../types/spmb';

type CmsTab = 'slider' | 'banners' | 'spotlight' | 'appearance' | 'timeline' | 'flow' | 'faq' | 'location' | 'seo';

const CMS_TAB_KEYS: readonly CmsTab[] = [
    'slider',
    'banners',
    'spotlight',
    'timeline',
    'flow',
    'faq',
    'appearance',
    'location',
    'seo',
];

interface WaveSummary {
    id: number;
    code: string;
    name: string;
    registration_start_date: string;
    registration_end_date: string;
    announcement_date: string | null;
    reregistration_start_date: string | null;
    reregistration_end_date: string | null;
    status: string;
}

const SAFE_CTA_URL_OPTIONS = [
    { value: '', label: 'Tanpa Tombol / Tidak Ditampilkan' },
    { value: '/daftar', label: 'Halaman Pendaftaran Akun (/daftar)' },
    { value: '/cek-status', label: 'Halaman Cek Pengumuman (/cek-status)' },
    { value: '/login', label: 'Halaman Masuk Pendaftar (/login)' },
    { value: '#banner', label: 'Bagian Sorotan & Banner (#banner)' },
    { value: '#alur-periode', label: 'Blok Alur & Periode Pendaftaran (#alur-periode)' },
    { value: '#program-unggulan', label: 'Kartu Program Unggulan (#program-unggulan)' },
    { value: '#linimasa', label: 'Bagian Linimasa SPMB (#linimasa)' },
    { value: '#keunggulan', label: 'Bagian Keunggulan Sekolah (#keunggulan)' },
    { value: '#alur', label: 'Bagian Alur Pendaftaran (#alur)' },
    { value: '#jadwal', label: 'Bagian Jadwal Gelombang (#jadwal)' },
    { value: '#jurusan', label: 'Bagian Jurusan / Peminatan (#jurusan)' },
    { value: '#jalur', label: 'Bagian Panduan Jalur & Syarat (#jalur)' },
    { value: '#faq', label: 'Bagian Pertanyaan Umum / FAQ (#faq)' },
    { value: '#lokasi', label: 'Bagian Lokasi Sekolah & Peta (#lokasi)' },
];

const HIGHLIGHT_ICON_OPTIONS = [
    { value: 'sparkles', label: 'Bintang Sorotan' },
    { value: 'shield', label: 'Perisai Transparansi' },
    { value: 'award', label: 'Penghargaan / Prestasi' },
    { value: 'graduation', label: 'Topi Kelulusan' },
    { value: 'book', label: 'Buku / Akademik' },
    { value: 'users', label: 'Komunitas / Siswa' },
    { value: 'clock', label: 'Waktu / Cepat' },
    { value: 'check', label: 'Centang Terverifikasi' },
];

const SOCIAL_PLATFORM_OPTIONS = [
    { value: 'instagram', label: 'Instagram' },
    { value: 'facebook', label: 'Facebook' },
    { value: 'youtube', label: 'YouTube' },
    { value: 'tiktok', label: 'TikTok' },
    { value: 'x', label: 'X (Twitter)' },
    { value: 'website', label: 'Website Resmi' },
];

const TIMELINE_ACCENT_DOT_CLASSES = ['bg-[#01a9ac]', 'bg-[#0ac282]', 'bg-[#fe9365]', 'bg-[#0ea5e9]', 'bg-[#fe5d70]'];

const TIMELINE_ICON_OPTIONS = [
    { value: 'calendar', label: 'Kalender' },
    { value: 'user-plus', label: 'Pendaftaran Akun' },
    { value: 'file-check', label: 'Unggah Berkas' },
    { value: 'clipboard-check', label: 'Verifikasi Panitia' },
    { value: 'award', label: 'Pengumuman Seleksi' },
    { value: 'check-circle', label: 'Daftar Ulang' },
];

const RECOMMENDED_FAQ_TEMPLATES: PortalFaqItem[] = [
    {
        question: 'Apakah pendaftaran SPMB dikenakan biaya?',
        answer: 'Secara umum pendaftaran bersifat gratis, kecuali apabila sekolah menetapkan biaya pendaftaran pada gelombang tertentu yang tercantum pada bagian Jadwal Gelombang.',
    },
    {
        question: 'Apakah calon murid wajib memiliki alamat email untuk mendaftar?',
        answer: 'Tidak wajib. Calon murid dapat mendaftar cukup menggunakan Nama Lengkap, Asal Sekolah (SMP/MTs), Nomor WhatsApp aktif, dan Kata Sandi. Kolom email bersifat opsional sesuai pengaturan sekolah.',
    },
    {
        question: 'Bagaimana cara masuk kembali ke akun Portal Calon Murid?',
        answer: 'Anda dapat masuk melalui halaman Masuk menggunakan Nomor WhatsApp aktif, 10 digit NISN, maupun email yang terdaftar, atau memakai kode OTP WhatsApp apabila fitur tersebut diaktifkan sekolah.',
    },
    {
        question: 'Bagaimana jika lupa kata sandi akun pendaftaran?',
        answer: 'Klik tautan Lupa Kata Sandi pada halaman Masuk untuk meminta kode OTP ke Nomor WhatsApp terdaftar, atau hubungi panitia melalui tombol Helpdesk WhatsApp agar dibantu pengaturan ulang kata sandi.',
    },
    {
        question: 'Berkas apa saja yang perlu disiapkan sebelum mengisi formulir?',
        answer: 'Siapkan foto atau pindaian jelas Kartu Keluarga (KK), Akta Kelahiran, rapor/ijazah atau Surat Keterangan Lulus, serta berkas pendukung sesuai jalur pilihan. Rincian lengkap tersedia pada bagian Panduan Jalur.',
    },
    {
        question: 'Format dan ukuran berkas apa yang didukung saat mengunggah dokumen?',
        answer: 'Sistem mendukung berkas gambar (JPG/PNG) maupun PDF sesuai batas ukuran yang tertera pada masing-masing syarat berkas. Pastikan dokumen tidak buram, tidak terpotong, dan mudah terbaca.',
    },
    {
        question: 'Apakah data formulir dan pilihan jurusan masih bisa diubah?',
        answer: 'Selama status pendaftaran masih Draft atau berstatus Perlu Revisi, Anda dapat memperbarui biodata, pilihan jurusan, dan berkas unggahan di Portal Calon Murid. Setelah diverifikasi penuh, perubahan dilakukan melalui panitia.',
    },
    {
        question: 'Bagaimana jika mengalami kendala saat mendaftar online?',
        answer: 'Calon murid atau orang tua dapat menghubungi panitia melalui tombol Helpdesk WhatsApp atau datang langsung ke loket Panitia SPMB sekolah pada jam layanan dengan membawa berkas persyaratan untuk dibantu pendaftaran oleh panitia.',
    },
    {
        question: 'Apakah saya perlu menyimpan Kartu Pendaftaran setelah mengirim formulir?',
        answer: 'Ya. Setelah formulir terkirim, unduh dan simpan Kartu Pendaftaran PDF dari Portal Calon Murid. Kartu dilengkapi kode QR resmi untuk memudahkan verifikasi keaslian data oleh panitia.',
    },
    {
        question: 'Bagaimana cara memeriksa status verifikasi dan kelulusan?',
        answer: 'Klik tombol Cek Status & Pengumuman lalu masukkan Nomor Pendaftaran atau NISN untuk melihat perkembangan berkas dan hasil seleksi secara langsung.',
    },
];

function isAnnouncementFaqItem(faq: PortalFaqItem): boolean {
    const combined = `${faq.question} ${faq.answer}`.toLowerCase();
    return (
        combined.includes('cek status & pengumuman') ||
        combined.includes('cek pengumuman') ||
        combined.includes('/cek-status') ||
        combined.includes('pengumuman hasil') ||
        combined.includes('pengumuman seleksi') ||
        combined.includes('hasil seleksi')
    );
}

export default function PortalManagerIndex({
    portalContent,
    timelineItems,
    spotlightInfo,
    featuredPrograms,
    heroAltCard,
    portalTypography,
    portalSeo,
    portalMap,
    bannerUrl,
    slides,
    banners,
    waves,
}: {
    portalContent: PortalContentData;
    portalTypography?: PortalTypographyData;
    portalSeo?: PortalSeoData;
    portalMap?: PortalMapData;
    timelineItems: PortalTimelineItem[];
    spotlightInfo: PortalSpotlightData;
    featuredPrograms: PortalFeaturedProgramsData;
    heroAltCard?: PortalHeroAltCardData;
    bannerUrl: string | null;
    slides: PortalSlideItem[];
    banners: PortalBannerItem[];
    waves: WaveSummary[];
}) {
    const page = usePage<SharedProps>();
    const { school } = page.props;
    const confirm = useConfirm();
    const { formatDateLong, formatDateRange } = useDateFormat();
    const [activeTab, setActiveTab] = useState<CmsTab>(() => readUrlEnumParam<CmsTab>('tab', CMS_TAB_KEYS, 'slider'));
    const [uploadingKey, setUploadingKey] = useState<string | null>(null);

    useEffect(() => {
        const nextTab = readUrlEnumParam<CmsTab>('tab', CMS_TAB_KEYS, 'slider');
        setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    }, [page.url]);

    useLastViewQuerySync({ tab: activeTab === 'slider' ? null : activeTab });

    const [slideModalOpen, setSlideModalOpen] = useState(false);
    const [editingSlide, setEditingSlide] = useState<PortalSlideItem | null>(null);
    const [templateModalMode, setTemplateModalMode] = useState<'closed' | 'gallery' | 'fill_form'>('closed');
    const [insertingTemplateId, setInsertingTemplateId] = useState<string | null>(null);

    const [bannerModalOpen, setBannerModalOpen] = useState(false);
    const [editingBanner, setEditingBanner] = useState<PortalBannerItem | null>(null);
    const [bannerTemplateModalMode, setBannerTemplateModalMode] = useState<'closed' | 'gallery' | 'fill_form'>(
        'closed',
    );
    const [insertingBannerTemplateId, setInsertingBannerTemplateId] = useState<string | null>(null);

    const form = useForm<{
        hero_badge: string;
        hero_title: string;
        hero_subtitle: string;
        hero_cta_primary_label: string;
        hero_cta_secondary_label: string;
        announcement_banner_enabled: boolean;
        announcement_banner_text: string;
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
        body_font_family: string;
        heading_font_family: string;
        body_font_size_px: number;
        heading_scale_percent: number;
        heading_weight: number;
        line_height: string;
        heading_letter_spacing: string;
        apply_to_auth_pages: boolean;
        stats_card_style: string;
        show_quota_capacity: boolean;
        topbar_enabled: boolean;
        topbar_whatsapp: string;
        topbar_email: string;
        social_links: PortalSocialLink[];
        navbar_autohide: boolean;
        show_timeline_section: boolean;
        timeline_section_title: string;
        timeline_items: PortalTimelineItem[];
        helpdesk_enabled: boolean;
        helpdesk_title: string;
        helpdesk_subtitle: string;
        helpdesk_whatsapp: string;
        helpdesk_prefill_message: string;
        show_spotlight_info_section: boolean;
        spotlight_flow_title: string;
        spotlight_flow_steps: string[];
        spotlight_notes_title: string;
        spotlight_notes_items: string[];
        spotlight_periods_title: string;
        spotlight_periods: PortalSpotlightPeriod[];
        show_featured_programs_section: boolean;
        featured_programs_title: string;
        featured_programs_subtitle: string;
        featured_programs: PortalFeaturedProgramItem[];
        announcement_feature_enabled: boolean;
        hero_alt_card_title: string;
        hero_alt_card_subtitle: string;
        hero_alt_card_points: string[];
        flow_steps: PortalFlowStep[];
        highlights: PortalHighlight[];
        faq_items: PortalFaqItem[];
        contact_hours: string;
        contact_whatsapp: string;
        footer_note: string;
        seo_meta_title: string;
        seo_meta_description: string;
        seo_meta_keywords: string;
        seo_og_title: string;
        seo_og_description: string;
        seo_og_image_alt: string;
        seo_twitter_card: string;
        seo_twitter_site: string;
        seo_site_url_override: string;
        seo_allow_indexing: boolean;
        seo_enable_faq_schema: boolean;
        seo_google_site_verification: string;
        seo_bing_site_verification: string;
        map_config_present: boolean;
        map_enabled: boolean;
        map_title: string;
        map_subtitle: string;
        map_address_override: string;
        map_landmark_note: string;
        map_embed_url: string;
        map_directions_url: string;
        map_latitude: string;
        map_longitude: string;
    }>({
        hero_badge: portalContent.hero_badge ?? '',
        hero_title: portalContent.hero_title ?? '',
        hero_subtitle: portalContent.hero_subtitle ?? '',
        hero_cta_primary_label: portalContent.hero_cta_primary_label ?? 'Daftar Sekarang',
        hero_cta_secondary_label: portalContent.hero_cta_secondary_label ?? 'Cek Status & Pengumuman',
        announcement_banner_enabled: portalContent.announcement_banner_enabled,
        announcement_banner_text: portalContent.announcement_banner_text ?? '',
        announcement_banner_type: portalContent.announcement_banner_type || 'info',
        show_stats_strip: portalContent.show_stats_strip,
        show_waves_section: portalContent.show_waves_section,
        show_quotas_section: portalContent.show_quotas_section,
        show_tracks_section: portalContent.show_tracks_section,
        show_flow_section: portalContent.show_flow_section,
        show_faq_section: portalContent.show_faq_section,
        slider_autoplay: portalContent.slider_autoplay ?? true,
        slider_interval_ms: portalContent.slider_interval_ms ?? 6000,
        show_banners_section: portalContent.show_banners_section ?? true,
        banners_section_title: portalContent.banners_section_title ?? 'Informasi & Sorotan SPMB',
        show_highlights_section: portalContent.show_highlights_section ?? true,
        show_quick_check_widget: portalContent.show_quick_check_widget ?? true,
        portal_font_family: portalContent.portal_font_family || 'open-sans',
        portal_font_scale: portalContent.portal_font_scale || 'normal',
        body_font_family: portalTypography?.body_font_family || portalContent.portal_font_family || 'open-sans',
        heading_font_family: portalTypography?.heading_font_family || 'same',
        body_font_size_px: portalTypography?.body_font_size_px ?? 14,
        heading_scale_percent: portalTypography?.heading_scale_percent ?? 100,
        heading_weight: portalTypography?.heading_weight ?? 800,
        line_height: portalTypography?.line_height || 'normal',
        heading_letter_spacing: portalTypography?.heading_letter_spacing || 'tight',
        apply_to_auth_pages: portalTypography?.apply_to_auth_pages ?? true,
        stats_card_style: portalContent.stats_card_style || 'colorful',
        show_quota_capacity: portalContent.show_quota_capacity ?? true,
        topbar_enabled: portalContent.topbar_enabled ?? true,
        topbar_whatsapp: portalContent.topbar_whatsapp ?? '',
        topbar_email: portalContent.topbar_email ?? '',
        social_links: portalContent.social_links_json ?? [],
        navbar_autohide: portalContent.navbar_autohide ?? true,
        show_timeline_section: portalContent.show_timeline_section ?? true,
        timeline_section_title: portalContent.timeline_section_title || 'Linimasa Pelaksanaan SPMB',
        timeline_items: timelineItems.map((item) => ({
            date_label: item.date_label,
            title: item.title,
            description: item.description,
            status: item.status || 'upcoming',
            icon: item.icon ?? 'calendar',
        })),
        helpdesk_enabled: portalContent.helpdesk_enabled ?? true,
        helpdesk_title: portalContent.helpdesk_title || 'Helpdesk Panitia SPMB',
        helpdesk_subtitle: portalContent.helpdesk_subtitle ?? '',
        helpdesk_whatsapp: portalContent.helpdesk_whatsapp ?? '',
        helpdesk_prefill_message: portalContent.helpdesk_prefill_message ?? '',
        show_spotlight_info_section: spotlightInfo.enabled,
        spotlight_flow_title: spotlightInfo.flow_title,
        spotlight_flow_steps: spotlightInfo.flow_steps,
        spotlight_notes_title: spotlightInfo.notes_title,
        spotlight_notes_items: spotlightInfo.notes_items,
        spotlight_periods_title: spotlightInfo.periods_title,
        spotlight_periods: spotlightInfo.periods.map((p) => ({
            title: p.title,
            date_range: p.date_range,
            badge_text: p.badge_text ?? '',
            badge_tone: p.badge_tone ?? 'pink',
            marker_color: p.marker_color ?? 'emerald',
        })),
        show_featured_programs_section: featuredPrograms.enabled,
        featured_programs_title: featuredPrograms.title,
        featured_programs_subtitle: featuredPrograms.subtitle ?? '',
        featured_programs: featuredPrograms.items.map((item) => ({
            title: item.title,
            description: item.description ?? '',
        })),
        announcement_feature_enabled: portalContent.announcement_feature_enabled ?? true,
        hero_alt_card_title:
            heroAltCard?.title ?? portalContent.hero_alt_card_title ?? 'Informasi & Layanan Pendaftaran',
        hero_alt_card_subtitle:
            heroAltCard?.subtitle ??
            portalContent.hero_alt_card_subtitle ??
            'Daftarkan calon murid secara online maupun langsung melalui loket panitia sekolah.',
        hero_alt_card_points: heroAltCard?.points ??
            portalContent.hero_alt_card_points_json ?? [
                'Pendaftaran mudah secara online langsung dari HP atau komputer.',
                'Lengkapi biodata, pilihan jurusan, dan berkas persyaratan resmi.',
                'Hubungi panitia SPMB melalui WhatsApp bila memerlukan bantuan.',
            ],
        flow_steps: portalContent.flow_steps_json ?? [],
        highlights: (portalContent.highlights_json ?? []).map((h) => ({
            title: h.title,
            description: h.description,
            icon: h.icon ?? 'sparkles',
        })),
        faq_items: portalContent.faq_items_json ?? [],
        contact_hours: portalContent.contact_hours ?? '',
        contact_whatsapp: portalContent.contact_whatsapp ?? '',
        footer_note: portalContent.footer_note ?? '',
        seo_meta_title: portalSeo?.meta_title ?? '',
        seo_meta_description: portalSeo?.meta_description ?? '',
        seo_meta_keywords: portalSeo?.meta_keywords ?? '',
        seo_og_title: portalSeo?.og_title ?? '',
        seo_og_description: portalSeo?.og_description ?? '',
        seo_og_image_alt: portalSeo?.og_image_alt ?? '',
        seo_twitter_card: portalSeo?.twitter_card || 'summary_large_image',
        seo_twitter_site: portalSeo?.twitter_site ?? '',
        seo_site_url_override: portalSeo?.site_url_override ?? '',
        seo_allow_indexing: portalSeo?.allow_indexing ?? true,
        seo_enable_faq_schema: portalSeo?.enable_faq_schema ?? true,
        seo_google_site_verification: portalSeo?.google_site_verification ?? '',
        seo_bing_site_verification: portalSeo?.bing_site_verification ?? '',
        map_config_present: true,
        map_enabled: portalMap?.enabled ?? false,
        map_title: portalMap?.title ?? 'Lokasi Sekolah',
        map_subtitle:
            portalMap?.subtitle ?? 'Kunjungi kampus kami atau buka petunjuk arah langsung melalui Google Maps.',
        map_address_override: portalMap?.address_override ?? '',
        map_landmark_note: portalMap?.landmark_note ?? '',
        map_embed_url: portalMap?.embed_url ?? '',
        map_directions_url: portalMap?.directions_url ?? '',
        map_latitude:
            portalMap?.latitude !== null && portalMap?.latitude !== undefined ? String(portalMap.latitude) : '',
        map_longitude:
            portalMap?.longitude !== null && portalMap?.longitude !== undefined ? String(portalMap.longitude) : '',
    });

    const slideForm = useForm({
        badge: '',
        title: '',
        subtitle: '',
        cta_primary_label: 'Daftar Sekarang',
        cta_primary_url: '/daftar',
        cta_secondary_label: 'Cek Pengumuman',
        cta_secondary_url: '/cek-status',
        theme_preset: 'teal',
        is_active: true,
        sort_order: 10,
    });

    const bannerForm = useForm({
        badge: '',
        title: '',
        description: '',
        cta_label: 'Selengkapnya',
        cta_url: '/daftar',
        accent_theme: 'teal',
        is_active: true,
        sort_order: 10,
    });

    function submitContentForm() {
        form.put('/admin/portal-manager', { preserveScroll: true });
    }

    function handleSaveContent(event: FormEvent) {
        event.preventDefault();
        submitContentForm();
    }

    function handleSyncTimelineFromWaves() {
        const activeWave = waves.find((w) => w.status === 'open') ?? waves[0];
        if (!activeWave) return;
        const selectionEnabled = school.admission_config?.selection_module_enabled ?? false;
        const reregistrationEnabled = school.admission_config?.reregistration_module_enabled ?? true;
        const synced: PortalTimelineItem[] = [
            {
                date_label: formatDateRange(activeWave.registration_start_date, activeWave.registration_end_date, true),
                title: `Pendaftaran ${activeWave.name}`,
                description:
                    'Calon murid membuat akun, melengkapi biodata, memilih jurusan, dan mengunggah dokumen persyaratan.',
                status: activeWave.status === 'open' ? 'active' : 'upcoming',
                icon: 'user-plus',
            },
            {
                date_label: 'Selama Periode Pendaftaran',
                title: selectionEnabled ? 'Verifikasi Berkas & Penilaian' : 'Verifikasi Berkas & Penerimaan',
                description: selectionEnabled
                    ? 'Panitia memeriksa kelengkapan berkas serta memproses penilaian seleksi secara objektif.'
                    : 'Panitia memeriksa kelengkapan berkas dan menerbitkan keputusan penerimaan secara berkala.',
                status: 'upcoming',
                icon: 'clipboard-check',
            },
            ...(form.data.announcement_feature_enabled && (selectionEnabled || activeWave.announcement_date)
                ? [
                      {
                          date_label: formatDateLong(activeWave.announcement_date, 'Sesuai Pengumuman Panitia'),
                          title: 'Pengumuman Hasil Seleksi',
                          description:
                              'Cek hasil kelulusan secara langsung melalui menu Cek Pengumuman atau Portal Pendaftar.',
                          status: activeWave.status === 'announced' ? 'active' : 'upcoming',
                          icon: 'award',
                      },
                  ]
                : []),
            ...(reregistrationEnabled
                ? [
                      {
                          date_label: formatDateRange(
                              activeWave.reregistration_start_date,
                              activeWave.reregistration_end_date,
                              true,
                              'Setelah Dinyatakan Diterima',
                          ),
                          title: 'Daftar Ulang Murid Baru',
                          description:
                              'Konfirmasi penerimaan dan penyerahan berkas administrasi bagi calon murid yang lolos.',
                          status: 'upcoming',
                          icon: 'check-circle',
                      },
                  ]
                : []),
        ];
        form.setData('timeline_items', synced);
    }

    function handleLoadRecommendedFaqs() {
        const existingKeys = new Set(form.data.faq_items.map((item) => item.question.trim().toLowerCase()));
        const remainingSlots = Math.max(0, 15 - form.data.faq_items.length);
        if (remainingSlots === 0) return;

        const candidates = RECOMMENDED_FAQ_TEMPLATES.filter((tpl) => {
            if (!form.data.announcement_feature_enabled && isAnnouncementFaqItem(tpl)) {
                return false;
            }
            return !existingKeys.has(tpl.question.trim().toLowerCase());
        }).slice(0, remainingSlots);

        if (candidates.length === 0) return;
        form.setData('faq_items', [...form.data.faq_items, ...candidates]);
    }

    const activeWaveForTemplate = waves.find((w) => w.status === 'open') ?? waves[0] ?? null;
    const heroTemplateContext = {
        schoolName: school.school_name,
        schoolLevel: school.school_level,
        activeWaveName: activeWaveForTemplate?.name ?? null,
        activeWaveRange: activeWaveForTemplate
            ? formatDateRange(
                  activeWaveForTemplate.registration_start_date,
                  activeWaveForTemplate.registration_end_date,
                  true,
              )
            : null,
        announcementEnabled: form.data.announcement_feature_enabled,
        selectionEnabled: school.admission_config?.selection_module_enabled ?? false,
        majorSelectionEnabled: school.admission_config?.major_selection_enabled ?? true,
    };

    function handleCustomizeFromTemplate(template: HeroSlideTemplateItem) {
        const isFillingCurrentForm = templateModalMode === 'fill_form';
        setTemplateModalMode('closed');
        slideForm.clearErrors();

        if (isFillingCurrentForm) {
            slideForm.setData({
                ...slideForm.data,
                badge: template.badge,
                title: template.title,
                subtitle: template.subtitle,
                cta_primary_label: template.cta_primary_label,
                cta_primary_url: template.cta_primary_url,
                cta_secondary_label: template.cta_secondary_label,
                cta_secondary_url: template.cta_secondary_url,
                theme_preset: template.theme_preset,
            });
            return;
        }

        setEditingSlide(null);
        slideForm.setData({
            badge: template.badge,
            title: template.title,
            subtitle: template.subtitle,
            cta_primary_label: template.cta_primary_label,
            cta_primary_url: template.cta_primary_url,
            cta_secondary_label: template.cta_secondary_label,
            cta_secondary_url: template.cta_secondary_url,
            theme_preset: template.theme_preset,
            is_active: true,
            sort_order: (slides.length + 1) * 10,
        });
        setSlideModalOpen(true);
    }

    function handleQuickInsertTemplate(template: HeroSlideTemplateItem) {
        if (slides.length >= 12) return;
        setInsertingTemplateId(template.id);
        router.post(
            '/admin/portal-manager/slides',
            {
                badge: template.badge,
                title: template.title,
                subtitle: template.subtitle,
                cta_primary_label: template.cta_primary_label,
                cta_primary_url: template.cta_primary_url,
                cta_secondary_label: template.cta_secondary_label,
                cta_secondary_url: template.cta_secondary_url,
                theme_preset: template.theme_preset,
                is_active: true,
                sort_order: (slides.length + 1) * 10,
            },
            {
                preserveScroll: true,
                onSuccess: () => setTemplateModalMode('closed'),
                onFinish: () => setInsertingTemplateId(null),
            },
        );
    }

    // --- Slide Handlers ---
    function openCreateSlideModal() {
        setEditingSlide(null);
        slideForm.clearErrors();
        slideForm.setData({
            badge: 'SPMB',
            title: '',
            subtitle: '',
            cta_primary_label: 'Daftar Sekarang',
            cta_primary_url: '/daftar',
            cta_secondary_label: 'Cek Pengumuman',
            cta_secondary_url: '/cek-status',
            theme_preset: 'teal',
            is_active: true,
            sort_order: (slides.length + 1) * 10,
        });
        setSlideModalOpen(true);
    }

    function openEditSlideModal(slide: PortalSlideItem) {
        setEditingSlide(slide);
        slideForm.clearErrors();
        slideForm.setData({
            badge: slide.badge ?? '',
            title: slide.title,
            subtitle: slide.subtitle ?? '',
            cta_primary_label: slide.cta_primary_label ?? '',
            cta_primary_url: slide.cta_primary_url ?? '',
            cta_secondary_label: slide.cta_secondary_label ?? '',
            cta_secondary_url: slide.cta_secondary_url ?? '',
            theme_preset: slide.theme_preset || 'teal',
            is_active: slide.is_active,
            sort_order: slide.sort_order,
        });
        setSlideModalOpen(true);
    }

    function handleSubmitSlide(event: FormEvent) {
        event.preventDefault();
        if (editingSlide) {
            slideForm.put(`/admin/portal-manager/slides/${editingSlide.id}`, {
                preserveScroll: true,
                onSuccess: () => setSlideModalOpen(false),
            });
        } else {
            slideForm.post('/admin/portal-manager/slides', {
                preserveScroll: true,
                onSuccess: () => setSlideModalOpen(false),
            });
        }
    }

    function handleToggleSlideActive(slide: PortalSlideItem) {
        router.put(
            `/admin/portal-manager/slides/${slide.id}`,
            {
                badge: slide.badge,
                title: slide.title,
                subtitle: slide.subtitle ?? '',
                cta_primary_label: slide.cta_primary_label ?? '',
                cta_primary_url: slide.cta_primary_url ?? '',
                cta_secondary_label: slide.cta_secondary_label ?? '',
                cta_secondary_url: slide.cta_secondary_url ?? '',
                theme_preset: slide.theme_preset,
                is_active: !slide.is_active,
                sort_order: slide.sort_order,
            },
            { preserveScroll: true },
        );
    }

    function handleUploadSlideImage(slideId: number, event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) return;
        setUploadingKey(`slide-${slideId}`);
        router.post(
            `/admin/portal-manager/slides/${slideId}/image`,
            { image: file },
            {
                forceFormData: true,
                preserveScroll: true,
                onFinish: () => {
                    setUploadingKey(null);
                    event.target.value = '';
                },
            },
        );
    }

    async function handleDeleteSlideImage(slide: PortalSlideItem) {
        const ok = await confirm({
            title: 'Hapus Gambar Slide',
            message: `Kembalikan slide "${slide.title}" ke latar tema warna modern tanpa foto?`,
            confirmLabel: 'Ya, Hapus Gambar',
            variant: 'warning',
        });
        if (!ok) return;
        router.delete(`/admin/portal-manager/slides/${slide.id}/image`, { preserveScroll: true });
    }

    async function handleDeleteSlide(slide: PortalSlideItem) {
        const ok = await confirm({
            title: 'Hapus Slide Hero',
            message: `Hapus slide "${slide.title}" secara permanen dari Hero Slider portal publik?`,
            confirmLabel: 'Ya, Hapus Slide',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/portal-manager/slides/${slide.id}`, { preserveScroll: true });
    }

    const bannerTemplateContext = {
        schoolName: school.school_name,
        schoolLevel: school.school_level,
        activeWaveName: activeWaveForTemplate?.name ?? null,
        activeWaveRange: heroTemplateContext.activeWaveRange,
        paymentModuleEnabled: school.payment_module_enabled,
        announcementEnabled: form.data.announcement_feature_enabled,
        majorSelectionEnabled: school.admission_config?.major_selection_enabled ?? true,
    };

    function handleCustomizeBannerFromTemplate(template: PortalBannerTemplateItem) {
        const isFillingCurrentForm = bannerTemplateModalMode === 'fill_form';
        setBannerTemplateModalMode('closed');
        bannerForm.clearErrors();

        if (isFillingCurrentForm) {
            bannerForm.setData({
                ...bannerForm.data,
                badge: template.badge,
                title: template.title,
                description: template.description,
                cta_label: template.cta_label,
                cta_url: template.cta_url,
                accent_theme: template.accent_theme,
            });
            return;
        }

        setEditingBanner(null);
        bannerForm.setData({
            badge: template.badge,
            title: template.title,
            description: template.description,
            cta_label: template.cta_label,
            cta_url: template.cta_url,
            accent_theme: template.accent_theme,
            is_active: true,
            sort_order: (banners.length + 1) * 10,
        });
        setBannerModalOpen(true);
    }

    function handleQuickInsertBannerTemplate(template: PortalBannerTemplateItem) {
        if (banners.length >= 10) return;
        setInsertingBannerTemplateId(template.id);
        router.post(
            '/admin/portal-manager/banners',
            {
                badge: template.badge,
                title: template.title,
                description: template.description,
                cta_label: template.cta_label,
                cta_url: template.cta_url,
                accent_theme: template.accent_theme,
                is_active: true,
                sort_order: (banners.length + 1) * 10,
            },
            {
                preserveScroll: true,
                onSuccess: () => setBannerTemplateModalMode('closed'),
                onFinish: () => setInsertingBannerTemplateId(null),
            },
        );
    }

    // --- Banner Handlers ---
    function openCreateBannerModal() {
        setEditingBanner(null);
        bannerForm.clearErrors();
        bannerForm.setData({
            badge: 'Info SPMB',
            title: '',
            description: '',
            cta_label: 'Selengkapnya',
            cta_url: '/daftar',
            accent_theme: 'teal',
            is_active: true,
            sort_order: (banners.length + 1) * 10,
        });
        setBannerModalOpen(true);
    }

    function openEditBannerModal(banner: PortalBannerItem) {
        setEditingBanner(banner);
        bannerForm.clearErrors();
        bannerForm.setData({
            badge: banner.badge ?? '',
            title: banner.title,
            description: banner.description ?? '',
            cta_label: banner.cta_label ?? '',
            cta_url: banner.cta_url ?? '',
            accent_theme: banner.accent_theme || 'teal',
            is_active: banner.is_active,
            sort_order: banner.sort_order,
        });
        setBannerModalOpen(true);
    }

    function handleSubmitBanner(event: FormEvent) {
        event.preventDefault();
        if (editingBanner) {
            bannerForm.put(`/admin/portal-manager/banners/${editingBanner.id}`, {
                preserveScroll: true,
                onSuccess: () => setBannerModalOpen(false),
            });
        } else {
            bannerForm.post('/admin/portal-manager/banners', {
                preserveScroll: true,
                onSuccess: () => setBannerModalOpen(false),
            });
        }
    }

    function handleToggleBannerActive(banner: PortalBannerItem) {
        router.put(
            `/admin/portal-manager/banners/${banner.id}`,
            {
                badge: banner.badge ?? '',
                title: banner.title,
                description: banner.description ?? '',
                cta_label: banner.cta_label ?? '',
                cta_url: banner.cta_url ?? '',
                accent_theme: banner.accent_theme,
                is_active: !banner.is_active,
                sort_order: banner.sort_order,
            },
            { preserveScroll: true },
        );
    }

    function handleUploadBannerImage(bannerId: number, event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) return;
        setUploadingKey(`banner-${bannerId}`);
        router.post(
            `/admin/portal-manager/banners/${bannerId}/image`,
            { image: file },
            {
                forceFormData: true,
                preserveScroll: true,
                onFinish: () => {
                    setUploadingKey(null);
                    event.target.value = '';
                },
            },
        );
    }

    async function handleDeleteBannerImage(banner: PortalBannerItem) {
        const ok = await confirm({
            title: 'Hapus Gambar Banner',
            message: `Kembalikan banner "${banner.title}" ke latar visual aksen warna?`,
            confirmLabel: 'Ya, Hapus Gambar',
            variant: 'warning',
        });
        if (!ok) return;
        router.delete(`/admin/portal-manager/banners/${banner.id}/image`, { preserveScroll: true });
    }

    async function handleDeleteBanner(banner: PortalBannerItem) {
        const ok = await confirm({
            title: 'Hapus Banner Informasi',
            message: `Hapus banner "${banner.title}" secara permanen dari portal publik?`,
            confirmLabel: 'Ya, Hapus Banner',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/portal-manager/banners/${banner.id}`, { preserveScroll: true });
    }

    interface PortalNavItem {
        key: CmsTab;
        label: string;
        description: string;
        category: string;
        icon: typeof LayoutTemplate;
        count?: number;
        activeDot?: boolean;
    }

    const navGroups: { title: string; items: PortalNavItem[] }[] = [
        {
            title: 'Visual & Sorotan',
            items: [
                {
                    key: 'slider',
                    label: 'Hero Slider',
                    description: 'Slide utama beranda & pengaturan putar otomatis',
                    category: 'Visual & Sorotan',
                    icon: Images,
                    count: slides.length,
                },
                {
                    key: 'banners',
                    label: 'Banner Informasi',
                    description: 'Kartu pengumuman visual dan tautan aksi portal',
                    category: 'Visual & Sorotan',
                    icon: ImageIcon,
                    count: banners.length,
                },
                {
                    key: 'spotlight',
                    label: 'Periode & Program',
                    description: 'Blok sorotan alur, periode pendaftaran & program unggulan',
                    category: 'Visual & Sorotan',
                    icon: Star,
                    activeDot: form.data.show_spotlight_info_section || form.data.show_featured_programs_section,
                },
            ],
        },
        {
            title: 'Konten Halaman',
            items: [
                {
                    key: 'timeline',
                    label: 'Linimasa & Bagian',
                    description: 'Tonggak jadwal SPMB, pita pengumuman & visibilitas bagian',
                    category: 'Konten Halaman',
                    icon: Calendar,
                    count: form.data.timeline_items.length,
                },
                {
                    key: 'flow',
                    label: 'Alur & Keunggulan',
                    description: 'Langkah pendaftaran dan kartu keunggulan sekolah',
                    category: 'Konten Halaman',
                    icon: ListOrdered,
                    count: form.data.flow_steps.length,
                },
                {
                    key: 'faq',
                    label: 'Helpdesk & FAQ',
                    description: 'Widget Helpdesk WhatsApp, daftar FAQ & kontak panitia',
                    category: 'Konten Halaman',
                    icon: HelpCircle,
                    count: form.data.faq_items.length,
                    activeDot: form.data.helpdesk_enabled,
                },
            ],
        },
        {
            title: 'Tampilan & Gaya',
            items: [
                {
                    key: 'appearance',
                    label: 'Tipografi & Navbar',
                    description: 'Font lokal, gaya kartu statistik & topbar media sosial',
                    category: 'Tampilan & Gaya',
                    icon: Palette,
                },
            ],
        },
        {
            title: 'Lokasi & Pencarian',
            items: [
                {
                    key: 'location',
                    label: 'Lokasi & Peta',
                    description: 'Alamat sekolah, jam layanan & sematan Google Maps',
                    category: 'Lokasi & Pencarian',
                    icon: MapPin,
                },
                {
                    key: 'seo',
                    label: 'SEO & Open Graph',
                    description: 'Meta pencarian, verifikasi situs & pratinjau tautan',
                    category: 'Lokasi & Pencarian',
                    icon: Search,
                },
            ],
        },
    ];

    const flatNavItems: PortalNavItem[] = navGroups.flatMap((group) => group.items);
    const activeNavIndex = Math.max(
        0,
        flatNavItems.findIndex((item) => item.key === activeTab),
    );
    const activeNavItem = flatNavItems[activeNavIndex] ?? flatNavItems[0];
    const ActiveNavIcon = activeNavItem.icon;
    const isSharedContentTab = activeTab !== 'slider' && activeTab !== 'banners';
    const mobileNavOptions = flatNavItems.map((item) => ({
        value: item.key,
        label: typeof item.count === 'number' ? `${item.label} (${item.count})` : item.label,
        description: `${item.category} · ${item.description}`,
    }));

    const liveTypo: PortalTypographyData = {
        body_font_family: form.data.body_font_family,
        heading_font_family: form.data.heading_font_family,
        body_font_size_px: form.data.body_font_size_px,
        heading_scale_percent: form.data.heading_scale_percent,
        heading_weight: form.data.heading_weight,
        line_height: form.data.line_height,
        heading_letter_spacing: form.data.heading_letter_spacing,
        apply_to_auth_pages: form.data.apply_to_auth_pages,
        custom_body_font_url: portalTypography?.custom_body_font_url ?? null,
        custom_body_font_name: portalTypography?.custom_body_font_name ?? null,
        custom_heading_font_url: portalTypography?.custom_heading_font_url ?? null,
        custom_heading_font_name: portalTypography?.custom_heading_font_name ?? null,
    };
    const fontPreviewStyle = getPortalTypographyStyle(liveTypo);

    const bodyFontOptions = portalTypography?.custom_body_font_url
        ? [
              ...PORTAL_FONT_OPTIONS,
              {
                  value: 'custom-body',
                  label: `Font Kustom: ${portalTypography.custom_body_font_name || 'Isi Portal'}`,
              },
          ]
        : PORTAL_FONT_OPTIONS;

    const headingFontOptions = portalTypography?.custom_heading_font_url
        ? [
              ...PORTAL_HEADING_FONT_OPTIONS,
              {
                  value: 'custom-heading',
                  label: `Font Kustom: ${portalTypography.custom_heading_font_name || 'Judul Portal'}`,
              },
          ]
        : PORTAL_HEADING_FONT_OPTIONS;

    function handleUploadCustomFont(slot: 'body' | 'heading', event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) return;
        setUploadingKey(`font-${slot}`);
        router.post(
            '/admin/portal-manager/fonts',
            { slot, file },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    if (slot === 'body') {
                        form.setData('body_font_family', 'custom-body');
                        form.setData('portal_font_family', 'custom-body');
                    } else {
                        form.setData('heading_font_family', 'custom-heading');
                    }
                },
                onFinish: () => {
                    setUploadingKey(null);
                    event.target.value = '';
                },
            },
        );
    }

    async function handleDeleteCustomFont(slot: 'body' | 'heading') {
        const label = slot === 'body' ? 'Font Isi Kustom' : 'Font Judul Kustom';
        const ok = await confirm({
            title: `Hapus ${label}`,
            message: `Hapus berkas ${label} dan kembalikan ke font lokal bawaan?`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/portal-manager/fonts/${slot}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (slot === 'body' && form.data.body_font_family === 'custom-body') {
                    form.setData('body_font_family', 'open-sans');
                    form.setData('portal_font_family', 'open-sans');
                }
                if (slot === 'heading' && form.data.heading_font_family === 'custom-heading') {
                    form.setData('heading_font_family', 'same');
                }
            },
        });
    }

    return (
        <>
            <Head title="Kelola Halaman Portal" />
            <PortalCustomFontStyle typography={liveTypo} />
            <PageHeader
                title="Kelola Halaman Portal Publik"
                description="Atur slide Hero Slider, Banner Informasi, jenis & ukuran font, gaya kartu statistik, navbar 2 lapisan & media sosial, linimasa modern, opsi daya tampung, Helpdesk WhatsApp, serta FAQ."
                icon={<Globe className="h-6 w-6" />}
                iconBgClass="bg-[#01a9ac]"
                breadcrumbs={[{ label: 'Pengaturan & Akses' }, { label: 'Kelola Halaman Portal' }]}
                actions={
                    <a
                        href="/"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-[#01a9ac] bg-[var(--surface-card)] px-4 py-2 text-[13px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                    >
                        <ExternalLink className="h-4 w-4" />
                        <span>Pratinjau Portal Publik</span>
                    </a>
                }
            />

            {/* Mobile & Tablet Compact Section Picker (< 1024px) — Zero Horizontal Overflow */}
            <div
                className="mb-4 rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3.5 lg:hidden"
                style={{ boxShadow: 'var(--shadow-card)' }}
            >
                <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold tracking-[0.06em] text-[var(--text-muted)] uppercase">
                        Menu Bagian Portal
                    </span>
                    <span className="rounded-full bg-[#01a9ac]/12 px-2 py-0.5 text-[11px] font-bold text-[#01a9ac]">
                        {activeNavIndex + 1} / {flatNavItems.length}
                    </span>
                </div>
                <CustomSelect
                    value={activeTab}
                    onChange={(val) => setActiveTab(val as CmsTab)}
                    options={mobileNavOptions}
                    searchable
                    placeholder="Pilih bagian portal..."
                />
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate text-[11.5px] text-[var(--text-muted)]">{activeNavItem.category}</span>
                    <div className="flex items-center gap-1.5">
                        {isSharedContentTab && form.isDirty && (
                            <button
                                type="button"
                                disabled={form.processing}
                                onClick={submitContentForm}
                                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] bg-[#01a9ac] px-3 py-1 text-[11.5px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                            >
                                <Save className="h-3.5 w-3.5" />
                                <span>{form.processing ? 'Menyimpan...' : 'Simpan'}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={activeNavIndex === 0}
                            onClick={() => {
                                const prev = flatNavItems[activeNavIndex - 1];
                                if (prev) setActiveTab(prev.key);
                            }}
                            aria-label="Bagian Sebelumnya"
                            className="inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] text-[var(--text-primary)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            disabled={activeNavIndex >= flatNavItems.length - 1}
                            onClick={() => {
                                const next = flatNavItems[activeNavIndex + 1];
                                if (next) setActiveTab(next.key);
                            }}
                            aria-label="Bagian Berikutnya"
                            className="inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] text-[var(--text-primary)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[248px_minmax(0,1fr)]">
                {/* Desktop Sticky Categorized Left Menu (>= 1024px) — All 9 Sections Visible at Once */}
                <aside
                    aria-label="Navigasi Bagian Kelola Portal"
                    className="hidden overflow-hidden rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] lg:sticky lg:top-[74px] lg:block"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-3">
                        <span className="text-[12.5px] font-bold text-[var(--text-heading)]">Navigasi Portal</span>
                        <span className="rounded-full bg-[var(--surface-canvas)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
                            {flatNavItems.length} Bagian
                        </span>
                    </div>

                    <nav className="divide-y divide-[var(--border-default)]/70 py-1">
                        {navGroups.map((group) => (
                            <div key={group.title} className="py-2">
                                <div className="px-4 pb-1.5 text-[10.5px] font-bold tracking-[0.07em] text-[var(--text-muted)] uppercase">
                                    {group.title}
                                </div>
                                <div className="space-y-0.5 px-2">
                                    {group.items.map((item) => {
                                        const Icon = item.icon;
                                        const active = activeTab === item.key;
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                onClick={() => setActiveTab(item.key)}
                                                aria-current={active ? 'page' : undefined}
                                                className={`relative flex w-full cursor-pointer items-center justify-between gap-2 rounded-[3px] px-3 py-2 text-left text-[12.5px] transition-colors ${
                                                    active
                                                        ? 'bg-[#01a9ac]/10 font-bold text-[#01a9ac]'
                                                        : 'font-medium text-[var(--text-primary)] hover:bg-[var(--surface-canvas)] hover:text-[var(--text-heading)]'
                                                }`}
                                            >
                                                {active && (
                                                    <span className="absolute top-1 bottom-1 left-0 w-[3px] rounded-r bg-[#01a9ac]" />
                                                )}
                                                <span className="flex min-w-0 items-center gap-2.5">
                                                    <Icon
                                                        className={`h-4 w-4 shrink-0 ${
                                                            active ? 'text-[#01a9ac]' : 'text-[var(--text-muted)]'
                                                        }`}
                                                    />
                                                    <span className="truncate">{item.label}</span>
                                                </span>
                                                <span className="flex shrink-0 items-center gap-1.5">
                                                    {item.activeDot && (
                                                        <span
                                                            className="h-2 w-2 rounded-full bg-[#0ac282]"
                                                            title="Bagian aktif di portal publik"
                                                        />
                                                    )}
                                                    {typeof item.count === 'number' && (
                                                        <span
                                                            className={`rounded-full px-1.5 py-0.5 text-[10.5px] leading-none font-bold ${
                                                                active
                                                                    ? 'bg-[#01a9ac]/15 text-[#01a9ac]'
                                                                    : 'bg-[var(--surface-canvas)] text-[var(--text-muted)]'
                                                            }`}
                                                        >
                                                            {item.count}
                                                        </span>
                                                    )}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </nav>

                    <div className="border-t border-[var(--border-default)] bg-[var(--surface-canvas)]/70 px-3.5 py-3">
                        {form.isDirty ? (
                            <div className="space-y-2">
                                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#fe9365]">
                                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#fe9365]" />
                                    <span>Ada perubahan belum disimpan</span>
                                </div>
                                <button
                                    type="button"
                                    disabled={form.processing}
                                    onClick={submitContentForm}
                                    className="inline-flex min-h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:opacity-60"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    <span>{form.processing ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                                </button>
                            </div>
                        ) : (
                            <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0ac282]" />
                                <span>Semua perubahan tersimpan</span>
                            </div>
                        )}
                    </div>
                </aside>

                {/* Active Section Content Editor */}
                <AdmintyCard collapsible={false} className="min-w-0">
                    {/* Active Section Header Strip */}
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-4">
                        <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] bg-[#01a9ac]/12 text-[#01a9ac]">
                                <ActiveNavIcon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="m-0 text-[15px] font-bold text-[var(--text-heading)]">
                                        {activeNavItem.label}
                                    </h2>
                                    <span className="hidden rounded-[2px] bg-[var(--surface-canvas)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)] sm:inline-block">
                                        {activeNavItem.category}
                                    </span>
                                </div>
                                <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                                    {activeNavItem.description}
                                </p>
                            </div>
                        </div>

                        {isSharedContentTab && (
                            <div className="flex flex-wrap items-center gap-2">
                                {form.isDirty && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fe9365]/15 px-2.5 py-1 text-[11px] font-semibold text-[#fe9365]">
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#fe9365]" />
                                        Belum disimpan
                                    </span>
                                )}
                                <button
                                    type="button"
                                    disabled={form.processing}
                                    onClick={submitContentForm}
                                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:opacity-60"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    <span>{form.processing ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                                </button>
                            </div>
                        )}
                    </div>

                    {/* TAB 1: HERO SLIDER */}
                    {activeTab === 'slider' && (
                        <div className="space-y-6">
                            <form
                                onSubmit={handleSaveContent}
                                noValidate
                                className="rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-4 sm:p-5"
                            >
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <SlidersHorizontal className="h-4 w-4 text-[#01a9ac]" />
                                        <h3 className="m-0 text-[14px] font-bold text-[var(--text-heading)]">
                                            Pengaturan Pemutaran Hero Slider
                                        </h3>
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={form.processing}
                                        className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        <span>{form.processing ? 'Menyimpan...' : 'Simpan Pengaturan Slider'}</span>
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                    <ToggleRow
                                        checked={form.data.slider_autoplay}
                                        onChange={(val) => form.setData('slider_autoplay', val)}
                                        label={
                                            <span className="text-[13px] font-semibold">
                                                Putar Slide Otomatis (Autoplay)
                                            </span>
                                        }
                                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-2.5"
                                    />

                                    <div>
                                        <CustomSelect
                                            value={String(form.data.slider_interval_ms)}
                                            onChange={(val) => form.setData('slider_interval_ms', Number(val) || 6000)}
                                            options={[
                                                { value: '4000', label: 'Interval Ganti: 4 Detik' },
                                                { value: '6000', label: 'Interval Ganti: 6 Detik (Standar)' },
                                                { value: '8000', label: 'Interval Ganti: 8 Detik' },
                                                { value: '10000', label: 'Interval Ganti: 10 Detik' },
                                            ]}
                                        />
                                    </div>

                                    <ToggleRow
                                        checked={form.data.show_quick_check_widget}
                                        onChange={(val) => form.setData('show_quick_check_widget', val)}
                                        variant="success"
                                        label={
                                            <span className="text-[13px] font-semibold">
                                                Tampilkan Widget Cek Cepat di Hero
                                            </span>
                                        }
                                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-2.5"
                                    />
                                </div>
                            </form>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h3 className="m-0 text-[15px] font-bold text-[var(--text-heading)]">
                                        Daftar Slide Hero ({slides.length} / 12)
                                    </h3>
                                    <p className="mt-0.5 mb-0 text-[12.5px] text-[var(--text-muted)]">
                                        Pilih template siap pakai yang dapat disesuaikan, unggah foto kegiatan/gedung
                                        sekolah (PNG/JPG/WEBP, maks 4 MB), atau atur 8 tema visual bawaan.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setTemplateModalMode('gallery')}
                                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-[#01a9ac] bg-[var(--surface-card)] px-3.5 py-2 text-[13px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                                    >
                                        <LayoutTemplate className="h-4 w-4" />
                                        <span>Template Siap Pakai</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={openCreateSlideModal}
                                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90"
                                    >
                                        <Plus className="h-4 w-4" />
                                        <span>Tambah Slide Hero</span>
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-4">
                                {slides.map((slide) => {
                                    const themeSpec = resolveHeroSlideTheme(slide.theme_preset);
                                    const isUploading = uploadingKey === `slide-${slide.id}`;
                                    return (
                                        <div
                                            key={slide.id}
                                            className="grid grid-cols-1 gap-4 rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] p-4 lg:grid-cols-12"
                                        >
                                            <div className="relative aspect-[16/9] overflow-hidden rounded-[4px] border border-[var(--border-default)] bg-[#121c2d] lg:col-span-4">
                                                <HeroSlideVisualBackground
                                                    themePreset={slide.theme_preset}
                                                    imageUrl={slide.image_url}
                                                    compact
                                                />
                                                {!slide.image_url && (
                                                    <div className="relative z-10 flex h-full w-full flex-col justify-end p-3.5 text-white">
                                                        <span className="text-[10px] font-bold tracking-wider uppercase opacity-80">
                                                            {slide.badge || themeSpec.shortLabel}
                                                        </span>
                                                        <span className="line-clamp-2 text-[13px] leading-snug font-bold">
                                                            {slide.title}
                                                        </span>
                                                    </div>
                                                )}
                                                <span
                                                    className={`absolute top-2 left-2 z-20 rounded-[4px] px-2 py-0.5 text-[10.5px] font-bold text-white ${
                                                        slide.is_active ? 'bg-[#0ac282]' : 'bg-[#64748b]'
                                                    }`}
                                                >
                                                    {slide.is_active ? 'Aktif' : 'Nonaktif'}
                                                </span>
                                                <span className="absolute top-2 right-2 z-20 rounded-[4px] bg-black/55 px-2 py-0.5 font-mono text-[10.5px] font-bold text-white">
                                                    #{slide.sort_order}
                                                </span>
                                            </div>

                                            <div className="flex flex-col justify-between gap-3 lg:col-span-8">
                                                <div>
                                                    {slide.badge && (
                                                        <span className="inline-block rounded-[4px] bg-[#01a9ac]/12 px-2 py-0.5 text-[11px] font-bold text-[#01a9ac]">
                                                            {slide.badge}
                                                        </span>
                                                    )}
                                                    <h4 className="mt-1.5 mb-1 text-[15px] font-bold text-[var(--text-heading)]">
                                                        {slide.title}
                                                    </h4>
                                                    {slide.subtitle && (
                                                        <p className="mt-0 mb-2 line-clamp-2 text-[12.5px] text-[var(--text-muted)]">
                                                            {slide.subtitle}
                                                        </p>
                                                    )}
                                                    <div className="flex flex-wrap gap-2 text-[11.5px]">
                                                        {slide.cta_primary_label && slide.cta_primary_url && (
                                                            <span className="rounded bg-[#0ac282]/12 px-2 py-0.5 font-semibold text-[#0ac282]">
                                                                CTA 1: {slide.cta_primary_label} (
                                                                {slide.cta_primary_url})
                                                            </span>
                                                        )}
                                                        {slide.cta_secondary_label && slide.cta_secondary_url && (
                                                            <span className="rounded bg-[var(--surface-canvas)] px-2 py-0.5 font-semibold text-[var(--text-muted)]">
                                                                CTA 2: {slide.cta_secondary_label} (
                                                                {slide.cta_secondary_url})
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-default)] pt-3">
                                                    <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91]">
                                                        <Upload className="h-3.5 w-3.5" />
                                                        <span>
                                                            {isUploading
                                                                ? 'Mengunggah...'
                                                                : slide.image_url
                                                                  ? 'Ganti Foto'
                                                                  : 'Unggah Foto'}
                                                        </span>
                                                        <input
                                                            type="file"
                                                            accept="image/png,image/jpeg,image/webp"
                                                            className="hidden"
                                                            disabled={isUploading}
                                                            onChange={(e) => handleUploadSlideImage(slide.id, e)}
                                                        />
                                                    </label>

                                                    {slide.image_url && (
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleDeleteSlideImage(slide)}
                                                            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe9365] px-2.5 py-1.5 text-[12px] font-semibold text-[#e66f3d] hover:bg-[#fe9365] hover:text-white"
                                                        >
                                                            <ImageIcon className="h-3.5 w-3.5" />
                                                            <span>Hapus Foto</span>
                                                        </button>
                                                    )}

                                                    <button
                                                        type="button"
                                                        onClick={() => openEditSlideModal(slide)}
                                                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] border border-[var(--border-default)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                        <span>Ubah</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleSlideActive(slide)}
                                                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] border border-[var(--border-default)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:border-[#404E67] hover:text-[var(--text-heading)]"
                                                    >
                                                        {slide.is_active ? (
                                                            <EyeOff className="h-3.5 w-3.5" />
                                                        ) : (
                                                            <Eye className="h-3.5 w-3.5" />
                                                        )}
                                                        <span>{slide.is_active ? 'Nonaktifkan' : 'Aktifkan'}</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => void handleDeleteSlide(slide)}
                                                        className="ml-auto inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe5d70] px-2.5 py-1.5 text-[12px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                        <span>Hapus</span>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* TAB 2: BANNER INFORMASI & PROMOSI */}
                    {activeTab === 'banners' && (
                        <div className="space-y-6">
                            <form
                                onSubmit={handleSaveContent}
                                noValidate
                                className="rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-4 sm:p-5"
                            >
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Sparkles className="h-4 w-4 text-[#01a9ac]" />
                                        <h3 className="m-0 text-[14px] font-bold text-[var(--text-heading)]">
                                            Pengaturan Bagian Banner Informasi
                                        </h3>
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={form.processing}
                                        className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        <span>{form.processing ? 'Menyimpan...' : 'Simpan Pengaturan Bagian'}</span>
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <ToggleRow
                                        checked={form.data.show_banners_section}
                                        onChange={(val) => form.setData('show_banners_section', val)}
                                        variant="success"
                                        label={
                                            <span className="text-[13px] font-semibold">
                                                Tampilkan Bagian Banner Informasi di Portal Publik
                                            </span>
                                        }
                                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-2.5"
                                    />
                                    <div>
                                        <input
                                            type="text"
                                            value={form.data.banners_section_title}
                                            onChange={(e) => form.setData('banners_section_title', e.target.value)}
                                            placeholder="Judul Bagian Banner (mis. Informasi & Sorotan SPMB)"
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                        />
                                    </div>
                                </div>
                            </form>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h3 className="m-0 text-[15px] font-bold text-[var(--text-heading)]">
                                        Daftar Banner Informasi & Promosi ({banners.length} / 10)
                                    </h3>
                                    <p className="mt-0.5 mb-0 text-[12.5px] text-[var(--text-muted)]">
                                        Pilih template siap pakai yang dapat disesuaikan, unggah poster/foto
                                        (PNG/JPG/WEBP, maks 4 MB), atau gunakan 8 tema aksen visual bawaan.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setBannerTemplateModalMode('gallery')}
                                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-[#01a9ac] bg-[var(--surface-card)] px-3.5 py-2 text-[13px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                                    >
                                        <LayoutTemplate className="h-4 w-4" />
                                        <span>Template Siap Pakai</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={openCreateBannerModal}
                                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90"
                                    >
                                        <Plus className="h-4 w-4" />
                                        <span>Tambah Banner Baru</span>
                                    </button>
                                </div>
                            </div>

                            {banners.length === 0 ? (
                                <div className="rounded-[5px] border border-dashed border-[var(--border-default)] bg-[var(--surface-canvas)] px-5 py-8 text-center">
                                    <p className="m-0 text-[13.5px] font-semibold text-[var(--text-heading)]">
                                        Belum ada banner informasi yang ditampilkan.
                                    </p>
                                    <p className="mt-1 mb-4 text-[12.5px] text-[var(--text-muted)]">
                                        Mulai cepat dengan memilih salah satu dari 8 template siap pakai atau buat
                                        banner baru dari awal.
                                    </p>
                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setBannerTemplateModalMode('gallery')}
                                            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#018e91]"
                                        >
                                            <LayoutTemplate className="h-3.5 w-3.5" />
                                            <span>Pilih Template Siap Pakai</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={openCreateBannerModal}
                                            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            <span>Tambah Banner Baru</span>
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    {banners.map((banner) => {
                                        const accent = resolveBannerAccentTheme(banner.accent_theme);
                                        const isUploading = uploadingKey === `banner-${banner.id}`;
                                        return (
                                            <div
                                                key={banner.id}
                                                className="flex flex-col overflow-hidden rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)]"
                                            >
                                                <div className="relative aspect-[16/8] w-full overflow-hidden border-b border-[var(--border-default)]">
                                                    <BannerVisualHeader
                                                        accentTheme={banner.accent_theme}
                                                        imageUrl={banner.image_url}
                                                        alt={banner.title}
                                                        badge={banner.badge}
                                                        showBadgePill={false}
                                                    />
                                                    <span
                                                        className={`absolute top-2.5 left-2.5 z-20 rounded-[4px] px-2 py-0.5 text-[10.5px] font-bold text-white ${
                                                            banner.is_active ? 'bg-[#0ac282]' : 'bg-[#64748b]'
                                                        }`}
                                                    >
                                                        {banner.is_active ? 'Aktif' : 'Nonaktif'}
                                                    </span>
                                                    <span className="absolute top-2.5 right-2.5 z-20 rounded-[4px] bg-black/55 px-2 py-0.5 font-mono text-[10.5px] font-bold text-white">
                                                        #{banner.sort_order}
                                                    </span>
                                                </div>

                                                <div className="flex flex-1 flex-col p-4">
                                                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                                                        {banner.badge && (
                                                            <span
                                                                className={`inline-block rounded-[4px] px-2 py-0.5 text-[10.5px] font-bold ${accent.badgeBg}`}
                                                            >
                                                                {banner.badge}
                                                            </span>
                                                        )}
                                                        <span className="rounded-[4px] bg-[var(--surface-canvas)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
                                                            Tema: {accent.shortLabel}
                                                        </span>
                                                    </div>
                                                    <h4 className="mt-0 mb-1 text-[14.5px] font-bold text-[var(--text-heading)]">
                                                        {banner.title}
                                                    </h4>
                                                    {banner.description && (
                                                        <p className="mt-0 mb-2.5 line-clamp-2 flex-1 text-[12.5px] text-[var(--text-muted)]">
                                                            {banner.description}
                                                        </p>
                                                    )}
                                                    {banner.cta_label && banner.cta_url && (
                                                        <div className="mb-3">
                                                            <span className="inline-block rounded bg-[#01a9ac]/12 px-2 py-0.5 text-[11px] font-semibold text-[#01a9ac]">
                                                                Tombol: {banner.cta_label} ({banner.cta_url})
                                                            </span>
                                                        </div>
                                                    )}

                                                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-[var(--border-default)] pt-3">
                                                        <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91]">
                                                            <Upload className="h-3.5 w-3.5" />
                                                            <span>
                                                                {isUploading
                                                                    ? 'Mengunggah...'
                                                                    : banner.image_url
                                                                      ? 'Ganti Gambar'
                                                                      : 'Unggah Gambar'}
                                                            </span>
                                                            <input
                                                                type="file"
                                                                accept="image/png,image/jpeg,image/webp"
                                                                className="hidden"
                                                                disabled={isUploading}
                                                                onChange={(e) => handleUploadBannerImage(banner.id, e)}
                                                            />
                                                        </label>

                                                        {banner.image_url && (
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleDeleteBannerImage(banner)}
                                                                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe9365] px-2.5 py-1.5 text-[12px] font-semibold text-[#e66f3d] hover:bg-[#fe9365] hover:text-white"
                                                            >
                                                                <span>Hapus Foto</span>
                                                            </button>
                                                        )}

                                                        <button
                                                            type="button"
                                                            onClick={() => openEditBannerModal(banner)}
                                                            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] border border-[var(--border-default)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                                        >
                                                            <Pencil className="h-3.5 w-3.5" />
                                                            <span>Ubah</span>
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => handleToggleBannerActive(banner)}
                                                            title={
                                                                banner.is_active
                                                                    ? 'Nonaktifkan banner'
                                                                    : 'Aktifkan banner'
                                                            }
                                                            aria-label={
                                                                banner.is_active
                                                                    ? 'Nonaktifkan banner'
                                                                    : 'Aktifkan banner'
                                                            }
                                                            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] border border-[var(--border-default)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:border-[#404E67] hover:text-[var(--text-heading)]"
                                                        >
                                                            {banner.is_active ? (
                                                                <EyeOff className="h-3.5 w-3.5" />
                                                            ) : (
                                                                <Eye className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => void handleDeleteBanner(banner)}
                                                            title="Hapus banner"
                                                            aria-label="Hapus banner"
                                                            className="ml-auto inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe5d70] px-2.5 py-1.5 text-[12px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* TABS 3–8: SHARED CONTENT FORM */}
                    {(activeTab === 'spotlight' ||
                        activeTab === 'appearance' ||
                        activeTab === 'timeline' ||
                        activeTab === 'flow' ||
                        activeTab === 'faq' ||
                        activeTab === 'location' ||
                        activeTab === 'seo') && (
                        <form onSubmit={handleSaveContent} noValidate className="space-y-6">
                            {activeTab === 'spotlight' && (
                                <PortalSpotlightCmsTab
                                    values={{
                                        show_spotlight_info_section: form.data.show_spotlight_info_section,
                                        spotlight_flow_title: form.data.spotlight_flow_title,
                                        spotlight_flow_steps: form.data.spotlight_flow_steps,
                                        spotlight_notes_title: form.data.spotlight_notes_title,
                                        spotlight_notes_items: form.data.spotlight_notes_items,
                                        spotlight_periods_title: form.data.spotlight_periods_title,
                                        spotlight_periods: form.data.spotlight_periods,
                                        show_featured_programs_section: form.data.show_featured_programs_section,
                                        featured_programs_title: form.data.featured_programs_title,
                                        featured_programs_subtitle: form.data.featured_programs_subtitle,
                                        featured_programs: form.data.featured_programs,
                                    }}
                                    waves={waves}
                                    formatDateRange={formatDateRange}
                                    onChange={(key, value) => form.setData((prev) => ({ ...prev, [key]: value }))}
                                />
                            )}

                            {/* TAB 4: TAMPILAN, FONT, GAYA KARTU & NAVBAR 2 LAPISAN */}
                            {activeTab === 'appearance' && (
                                <div className="space-y-6">
                                    {/* Tipografi Portal Lengkap */}
                                    <div className="space-y-5 rounded-[5px] border border-[var(--border-default)] p-5">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <Type className="h-4 w-4 text-[#01a9ac]" />
                                                    <h3 className="m-0 text-[14.5px] font-bold text-[var(--text-heading)]">
                                                        Pengaturan Tipografi & Font Portal Publik
                                                    </h3>
                                                </div>
                                                <p className="mt-1 mb-0 text-[12.5px] text-[var(--text-muted)]">
                                                    Atur pasangan font judul & isi, ukuran teks, ketebalan, jarak baris,
                                                    dan unggah font kustom lokal (`.woff2` / `.ttf` / `.otf`) — 100%
                                                    offline.
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    form.setData((prev) => ({
                                                        ...prev,
                                                        portal_font_family: 'open-sans',
                                                        portal_font_scale: 'normal',
                                                        body_font_family: 'open-sans',
                                                        heading_font_family: 'same',
                                                        body_font_size_px: 14,
                                                        heading_scale_percent: 100,
                                                        heading_weight: 800,
                                                        line_height: 'normal',
                                                        heading_letter_spacing: 'tight',
                                                        apply_to_auth_pages: true,
                                                    }))
                                                }
                                                className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                            >
                                                Reset ke Bawaan
                                            </button>
                                        </div>

                                        {/* Quick 1-Click Presets */}
                                        <div className="space-y-2">
                                            <div className="text-[12px] font-bold text-[var(--text-heading)]">
                                                Preset Pasangan Font Cepat
                                            </div>
                                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                                                {PORTAL_FONT_PRESETS.map((preset) => {
                                                    const active =
                                                        form.data.body_font_family === preset.body_font_family &&
                                                        form.data.heading_font_family === preset.heading_font_family;
                                                    return (
                                                        <button
                                                            key={preset.id}
                                                            type="button"
                                                            onClick={() =>
                                                                form.setData((prev) => ({
                                                                    ...prev,
                                                                    portal_font_family: preset.body_font_family,
                                                                    body_font_family: preset.body_font_family,
                                                                    heading_font_family: preset.heading_font_family,
                                                                    body_font_size_px: preset.body_font_size_px,
                                                                    heading_scale_percent: preset.heading_scale_percent,
                                                                    heading_weight: preset.heading_weight,
                                                                    line_height: preset.line_height,
                                                                    heading_letter_spacing:
                                                                        preset.heading_letter_spacing,
                                                                }))
                                                            }
                                                            className={`cursor-pointer rounded-xl border-2 p-3 text-left transition-all ${
                                                                active
                                                                    ? 'border-[#01a9ac] bg-[#01a9ac]/[0.05] ring-2 ring-[#01a9ac]/15'
                                                                    : 'border-[var(--border-default)] hover:border-[#01a9ac]/50'
                                                            }`}
                                                        >
                                                            <div className="text-[13px] font-bold text-[var(--text-heading)]">
                                                                {preset.label}
                                                            </div>
                                                            <div className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                                                                {preset.description}
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Font Family Pickers */}
                                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                            <div>
                                                <label className="mb-1.5 block text-[12.5px] font-semibold">
                                                    Font Isi / Paragraf Utama
                                                </label>
                                                <CustomSelect
                                                    value={form.data.body_font_family}
                                                    onChange={(val) =>
                                                        form.setData((prev) => ({
                                                            ...prev,
                                                            body_font_family: val,
                                                            portal_font_family: val,
                                                        }))
                                                    }
                                                    options={bodyFontOptions}
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1.5 block text-[12.5px] font-semibold">
                                                    Font Judul (Hero & Sub-Bagian)
                                                </label>
                                                <CustomSelect
                                                    value={form.data.heading_font_family}
                                                    onChange={(val) => form.setData('heading_font_family', val)}
                                                    options={headingFontOptions}
                                                />
                                            </div>
                                        </div>

                                        {/* Size, Weight, Line Height, Letter Spacing */}
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Ukuran Teks Isi
                                                </label>
                                                <CustomSelect
                                                    value={String(form.data.body_font_size_px)}
                                                    onChange={(val) => form.setData('body_font_size_px', Number(val))}
                                                    options={PORTAL_BODY_SIZE_OPTIONS}
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Skala Judul
                                                </label>
                                                <CustomSelect
                                                    value={String(form.data.heading_scale_percent)}
                                                    onChange={(val) =>
                                                        form.setData('heading_scale_percent', Number(val))
                                                    }
                                                    options={PORTAL_HEADING_SCALE_OPTIONS}
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Ketebalan Judul
                                                </label>
                                                <CustomSelect
                                                    value={String(form.data.heading_weight)}
                                                    onChange={(val) => form.setData('heading_weight', Number(val))}
                                                    options={PORTAL_HEADING_WEIGHT_OPTIONS}
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Jarak Baris
                                                </label>
                                                <CustomSelect
                                                    value={form.data.line_height}
                                                    onChange={(val) => form.setData('line_height', val)}
                                                    options={PORTAL_LINE_HEIGHT_OPTIONS}
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Spasi Huruf Judul
                                                </label>
                                                <CustomSelect
                                                    value={form.data.heading_letter_spacing}
                                                    onChange={(val) => form.setData('heading_letter_spacing', val)}
                                                    options={PORTAL_LETTER_SPACING_OPTIONS}
                                                />
                                            </div>
                                        </div>

                                        {/* Custom Local Font Upload */}
                                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                            {(['body', 'heading'] as const).map((slot) => {
                                                const isBody = slot === 'body';
                                                const name = isBody
                                                    ? portalTypography?.custom_body_font_name
                                                    : portalTypography?.custom_heading_font_name;
                                                const hasFile = isBody
                                                    ? Boolean(portalTypography?.custom_body_font_url)
                                                    : Boolean(portalTypography?.custom_heading_font_url);
                                                const busy = uploadingKey === `font-${slot}`;
                                                return (
                                                    <div
                                                        key={slot}
                                                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border-input)] bg-[var(--surface-canvas)]/60 p-3"
                                                    >
                                                        <div className="min-w-0 flex-1">
                                                            <div className="text-[12px] font-bold text-[var(--text-heading)]">
                                                                {isBody ? 'Font Kustom Isi' : 'Font Kustom Judul'}{' '}
                                                                (Opsional)
                                                            </div>
                                                            <div className="truncate text-[11.5px] text-[var(--text-muted)]">
                                                                {hasFile
                                                                    ? name || 'Berkas font aktif'
                                                                    : 'Format .woff2, .ttf, atau .otf (maks 2 MB)'}
                                                            </div>
                                                        </div>
                                                        <div className="flex shrink-0 items-center gap-1.5">
                                                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#404E67] px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:opacity-90">
                                                                <Upload className="h-3.5 w-3.5" />
                                                                <span>{busy ? 'Mengunggah...' : 'Unggah'}</span>
                                                                <input
                                                                    type="file"
                                                                    accept=".woff2,.ttf,.otf,font/woff2,font/ttf,font/otf"
                                                                    disabled={busy}
                                                                    onChange={(e) => handleUploadCustomFont(slot, e)}
                                                                    className="hidden"
                                                                />
                                                            </label>
                                                            {hasFile && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteCustomFont(slot)}
                                                                    className="cursor-pointer rounded-[2px] border border-[#fe5d70] px-2 py-1.5 text-[11.5px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                                >
                                                                    Hapus
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        <ToggleRow
                                            checked={form.data.apply_to_auth_pages}
                                            onChange={(val) => form.setData('apply_to_auth_pages', val)}
                                            label={
                                                <span className="text-[12.5px]">
                                                    <strong>
                                                        Terapkan juga ke halaman Daftar, Masuk, dan Lupa Sandi
                                                    </strong>{' '}
                                                    agar pengalaman tampilan calon murid konsisten di seluruh portal
                                                    publik.
                                                </span>
                                            }
                                            className="rounded-[4px] border border-[var(--border-default)] p-3"
                                        />

                                        {/* Live Typography Preview */}
                                        <div
                                            className="spmb-portal-scope space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-canvas)] p-4 sm:p-6"
                                            style={fontPreviewStyle}
                                        >
                                            <div className="text-[11px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                                Pratinjau Tipografi Portal Langsung
                                            </div>
                                            <div className="portal-hero-title text-[var(--text-heading)]">
                                                Penerimaan Murid Baru
                                            </div>
                                            <h3 className="portal-heading-lg m-0 text-[var(--text-heading)]">
                                                Jadwal, Jurusan & Persyaratan Resmi
                                            </h3>
                                            <p className="m-0 text-[var(--text-muted)]">
                                                Contoh paragraf informasi jalur seleksi, persyaratan berkas, dan panduan
                                                pendaftaran calon murid baru yang nyaman dibaca di layar HD, Full HD,
                                                maupun ponsel.
                                            </p>
                                            <div className="flex flex-wrap gap-2 pt-1">
                                                <span className="inline-flex items-center rounded-lg bg-[#01a9ac] px-3.5 py-1.5 text-[12.5px] font-bold text-white">
                                                    Daftar Sekarang
                                                </span>
                                                <span className="inline-flex items-center rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--text-heading)]">
                                                    Lihat Jurusan
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Gaya Kartu Statistik & Opsi Daya Tampung */}
                                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                                        <div className="space-y-3 rounded-[5px] border border-[var(--border-default)] p-5">
                                            <h3 className="m-0 text-[14.5px] font-bold text-[var(--text-heading)]">
                                                Gaya Kartu Statistik Singkat SPMB
                                            </h3>
                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                <button
                                                    type="button"
                                                    onClick={() => form.setData('stats_card_style', 'colorful')}
                                                    className={`cursor-pointer rounded-xl border-2 p-3 text-left transition-all ${
                                                        form.data.stats_card_style === 'colorful'
                                                            ? 'border-[#01a9ac] ring-2 ring-[#01a9ac]/20'
                                                            : 'border-[var(--border-default)]'
                                                    }`}
                                                >
                                                    <div className="mb-2 grid grid-cols-4 gap-1.5">
                                                        <span className="h-5 rounded bg-gradient-to-br from-[#01a9ac] to-[#01dbdf]" />
                                                        <span className="h-5 rounded bg-gradient-to-br from-[#0ac282] to-[#0df3a3]" />
                                                        <span className="h-5 rounded bg-gradient-to-br from-[#fe9365] to-[#feb798]" />
                                                        <span className="h-5 rounded bg-gradient-to-br from-[#fe5d70] to-[#fe909d]" />
                                                    </div>
                                                    <div className="text-[13px] font-bold text-[var(--text-heading)]">
                                                        Warna-Warni Gradien
                                                    </div>
                                                    <div className="text-[11.5px] text-[var(--text-muted)]">
                                                        Selaras dengan kartu statistik Panel Admin
                                                    </div>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => form.setData('stats_card_style', 'solid')}
                                                    className={`cursor-pointer rounded-xl border-2 p-3 text-left transition-all ${
                                                        form.data.stats_card_style === 'solid'
                                                            ? 'border-[#01a9ac] ring-2 ring-[#01a9ac]/20'
                                                            : 'border-[var(--border-default)]'
                                                    }`}
                                                >
                                                    <div className="mb-2 grid grid-cols-4 gap-1.5">
                                                        <span className="h-5 rounded border border-[var(--border-default)] bg-[var(--surface-canvas)]" />
                                                        <span className="h-5 rounded border border-[var(--border-default)] bg-[var(--surface-canvas)]" />
                                                        <span className="h-5 rounded border border-[var(--border-default)] bg-[var(--surface-canvas)]" />
                                                        <span className="h-5 rounded border border-[var(--border-default)] bg-[var(--surface-canvas)]" />
                                                    </div>
                                                    <div className="text-[13px] font-bold text-[var(--text-heading)]">
                                                        Polos / Solid Minimalis
                                                    </div>
                                                    <div className="text-[11.5px] text-[var(--text-muted)]">
                                                        Bersih & netral mengikuti Mode Terang/Gelap
                                                    </div>
                                                </button>
                                            </div>
                                        </div>

                                        <div className="space-y-3 rounded-[5px] border border-[var(--border-default)] p-5">
                                            <h3 className="m-0 text-[14.5px] font-bold text-[var(--text-heading)]">
                                                Tampilan Daya Tampung & Perilaku Navbar
                                            </h3>
                                            <ToggleRow
                                                checked={form.data.show_quota_capacity}
                                                onChange={(val) => form.setData('show_quota_capacity', val)}
                                                variant="success"
                                                label="Tampilkan Angka Daya Tampung / Kuota"
                                                description="Jika dinonaktifkan, kartu Total Daya Tampung pada statistik diganti menjadi jumlah Program Unggulan (tetap 4 kartu simetris), dan daftar Jurusan / Peminatan tetap tampil tanpa jumlah kursi atau matriks kuota."
                                                className="rounded-[4px] border border-[var(--border-default)] p-3"
                                            />

                                            <ToggleRow
                                                checked={form.data.navbar_autohide}
                                                onChange={(val) => form.setData('navbar_autohide', val)}
                                                label="Navbar Auto-Hide saat Scroll"
                                                description="Navbar otomatis tersembunyi halus saat menggulir ke bawah dan muncul kembali saat menggulir ke atas."
                                                className="rounded-[4px] border border-[var(--border-default)] p-3"
                                            />
                                        </div>
                                    </div>

                                    {/* Navbar Lapisan 1: WA, Email & Media Sosial */}
                                    <div className="space-y-4 rounded-[5px] border border-[var(--border-default)] p-5">
                                        <ToggleRow
                                            checked={form.data.topbar_enabled}
                                            onChange={(val) => form.setData('topbar_enabled', val)}
                                            label={
                                                <span className="text-[14px] font-bold text-[var(--text-heading)]">
                                                    Aktifkan Navbar Lapisan 1 (Info Kontak & Media Sosial)
                                                </span>
                                            }
                                        />

                                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                            <div>
                                                <label className="mb-1 block text-[12.5px] font-semibold">
                                                    Nomor WhatsApp Lapisan 1
                                                </label>
                                                <NumericInput
                                                    maxLength={15}
                                                    value={form.data.topbar_whatsapp}
                                                    onChange={(digits) => form.setData('topbar_whatsapp', digits)}
                                                    placeholder="Contoh: 081234567890 (angka saja)"
                                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                                />
                                                {form.errors.topbar_whatsapp && (
                                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                        {form.errors.topbar_whatsapp}
                                                    </p>
                                                )}
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12.5px] font-semibold">
                                                    Email Resmi Lapisan 1
                                                </label>
                                                <input
                                                    type="email"
                                                    value={form.data.topbar_email}
                                                    onChange={(e) => form.setData('topbar_email', e.target.value)}
                                                    placeholder="Contoh: info@sekolah.sch.id"
                                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-3 border-t border-[var(--border-default)] pt-4">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-[13.5px] font-bold text-[var(--text-heading)]">
                                                    Ikon Media Sosial ({form.data.social_links.length} / 8)
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        form.setData('social_links', [
                                                            ...form.data.social_links,
                                                            { platform: 'instagram', label: '', url: '' },
                                                        ])
                                                    }
                                                    className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    <span>Tambah Sosmed</span>
                                                </button>
                                            </div>

                                            {form.errors.social_links && (
                                                <p className="m-0 text-[12px] text-[#fe5d70]">
                                                    {form.errors.social_links}
                                                </p>
                                            )}

                                            <div className="space-y-2.5">
                                                {form.data.social_links.map((soc, idx) => (
                                                    <div
                                                        key={idx}
                                                        className="grid grid-cols-1 gap-3 rounded-[4px] border border-[var(--border-default)] p-3 sm:grid-cols-12"
                                                    >
                                                        <div className="sm:col-span-3">
                                                            <CustomSelect
                                                                value={soc.platform}
                                                                onChange={(val) => {
                                                                    const copy = [...form.data.social_links];
                                                                    copy[idx] = { ...soc, platform: val };
                                                                    form.setData('social_links', copy);
                                                                }}
                                                                options={SOCIAL_PLATFORM_OPTIONS}
                                                            />
                                                        </div>
                                                        <div className="sm:col-span-3">
                                                            <input
                                                                type="text"
                                                                value={soc.label ?? ''}
                                                                onChange={(e) => {
                                                                    const copy = [...form.data.social_links];
                                                                    copy[idx] = { ...soc, label: e.target.value };
                                                                    form.setData('social_links', copy);
                                                                }}
                                                                placeholder="Label (mis. @sekolah)"
                                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                            />
                                                        </div>
                                                        <div className="sm:col-span-5">
                                                            <input
                                                                type="url"
                                                                value={soc.url}
                                                                onChange={(e) => {
                                                                    const copy = [...form.data.social_links];
                                                                    copy[idx] = { ...soc, url: e.target.value };
                                                                    form.setData('social_links', copy);
                                                                }}
                                                                placeholder="https://instagram.com/sekolah"
                                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                            />
                                                        </div>
                                                        <div className="flex items-center justify-end sm:col-span-1">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    form.setData(
                                                                        'social_links',
                                                                        form.data.social_links.filter(
                                                                            (_, i) => i !== idx,
                                                                        ),
                                                                    )
                                                                }
                                                                className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-2 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                                {form.data.social_links.length === 0 && (
                                                    <p className="m-0 text-[12px] text-[var(--text-muted)]">
                                                        Belum ada tautan media sosial. Klik{' '}
                                                        <strong>Tambah Sosmed</strong> untuk menampilkan ikon media
                                                        sosial di Lapisan 1 Navbar dan Footer.
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* TAB 4: LINIMASA MODERN, PENGUMUMAN & VISIBILITAS BAGIAN */}
                            {activeTab === 'timeline' && (
                                <div className="space-y-6">
                                    {/* Timeline Editor */}
                                    <div className="space-y-4 rounded-[5px] border border-[var(--border-default)] p-5">
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <ToggleRow
                                                checked={form.data.show_timeline_section}
                                                onChange={(val) => form.setData('show_timeline_section', val)}
                                                variant="success"
                                                label={
                                                    <span className="text-[14px] font-bold text-[var(--text-heading)]">
                                                        Tampilkan Linimasa Pelaksanaan SPMB
                                                    </span>
                                                }
                                                className="flex-1"
                                            />

                                            <div className="flex flex-wrap gap-2">
                                                {waves.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={handleSyncTimelineFromWaves}
                                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border border-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                                    >
                                                        <Wand2 className="h-3.5 w-3.5" />
                                                        <span>Isi Otomatis dari Gelombang Aktif</span>
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        form.setData('timeline_items', [
                                                            ...form.data.timeline_items,
                                                            {
                                                                date_label: '',
                                                                title: '',
                                                                description: '',
                                                                status: 'upcoming',
                                                                icon: 'calendar',
                                                            },
                                                        ])
                                                    }
                                                    className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#0ac282] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    <span>Tambah Tonggak</span>
                                                </button>
                                            </div>
                                        </div>

                                        <div>
                                            <label className="mb-1 block text-[12.5px] font-semibold">
                                                Judul Bagian Linimasa
                                            </label>
                                            <input
                                                type="text"
                                                value={form.data.timeline_section_title}
                                                onChange={(e) => form.setData('timeline_section_title', e.target.value)}
                                                placeholder="Linimasa Pelaksanaan SPMB"
                                                className="w-full max-w-md rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                            />
                                        </div>

                                        <div className="space-y-3">
                                            {form.data.timeline_items.map((item, idx) => (
                                                <div
                                                    key={idx}
                                                    className="space-y-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)]/50 p-4"
                                                >
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="inline-flex items-center gap-2 text-[12px] font-bold text-[var(--text-heading)]">
                                                                <span
                                                                    className={`h-2.5 w-2.5 rounded-full ${TIMELINE_ACCENT_DOT_CLASSES[idx % TIMELINE_ACCENT_DOT_CLASSES.length]}`}
                                                                />
                                                                <span>Tonggak #{idx + 1}</span>
                                                            </span>
                                                            {!form.data.announcement_feature_enabled &&
                                                                (item.title.toLowerCase().includes('pengumuman') ||
                                                                    item.title
                                                                        .toLowerCase()
                                                                        .includes('hasil seleksi') ||
                                                                    item.description
                                                                        .toLowerCase()
                                                                        .includes('cek pengumuman')) && (
                                                                    <span className="rounded-full bg-[#fe9365]/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#c85620] dark:text-[#ffb08d]">
                                                                        Disembunyikan di portal saat Pengumuman nonaktif
                                                                    </span>
                                                                )}
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                form.setData(
                                                                    'timeline_items',
                                                                    form.data.timeline_items.filter(
                                                                        (_, i) => i !== idx,
                                                                    ),
                                                                )
                                                            }
                                                            className="cursor-pointer rounded-[2px] border border-[#fe5d70] px-2 py-1 text-[11px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                        >
                                                            Hapus
                                                        </button>
                                                    </div>

                                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                                                        <div className="sm:col-span-4">
                                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                                Tanggal / Periode
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={item.date_label}
                                                                onChange={(e) => {
                                                                    const copy = [...form.data.timeline_items];
                                                                    copy[idx] = { ...item, date_label: e.target.value };
                                                                    form.setData('timeline_items', copy);
                                                                }}
                                                                placeholder="Tahap 1 / 1–30 Juni 2027"
                                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                            />
                                                        </div>
                                                        <div className="sm:col-span-5">
                                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                                Judul Tahap
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={item.title}
                                                                onChange={(e) => {
                                                                    const copy = [...form.data.timeline_items];
                                                                    copy[idx] = { ...item, title: e.target.value };
                                                                    form.setData('timeline_items', copy);
                                                                }}
                                                                placeholder="Pendaftaran Dibuka"
                                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                            />
                                                        </div>
                                                        <div className="sm:col-span-3">
                                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                                Ikon Vektor
                                                            </label>
                                                            <CustomSelect
                                                                value={item.icon ?? 'calendar'}
                                                                onChange={(val) => {
                                                                    const copy = [...form.data.timeline_items];
                                                                    copy[idx] = { ...item, icon: val };
                                                                    form.setData('timeline_items', copy);
                                                                }}
                                                                options={TIMELINE_ICON_OPTIONS}
                                                            />
                                                        </div>
                                                        <div className="sm:col-span-12">
                                                            <input
                                                                type="text"
                                                                value={item.description}
                                                                onChange={(e) => {
                                                                    const copy = [...form.data.timeline_items];
                                                                    copy[idx] = {
                                                                        ...item,
                                                                        description: e.target.value,
                                                                    };
                                                                    form.setData('timeline_items', copy);
                                                                }}
                                                                placeholder="Deskripsi singkat kegiatan tahap ini..."
                                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Fitur Pengumuman Hasil Seleksi (Opsional + Kartu Pengganti Hero) */}
                                    <div className="space-y-4 rounded-[5px] border border-[#01a9ac]/40 bg-[#01a9ac]/[0.04] p-5">
                                        <ToggleRow
                                            checked={form.data.announcement_feature_enabled}
                                            onChange={(val) => form.setData('announcement_feature_enabled', val)}
                                            label="Aktifkan Fitur Pengumuman Hasil Seleksi di Portal Publik"
                                            description={
                                                <>
                                                    Matikan opsi ini bila sekolah tidak menggunakan fitur cek pengumuman
                                                    hasil online. Portal publik akan otomatis
                                                    menyembunyikan/menyesuaikan slide, linimasa, alur, FAQ, dan tombol
                                                    terkait <strong>Pengumuman Hasil Seleksi</strong> (tanpa menghapus
                                                    data yang sudah tersimpan), lalu mengganti kotak pencarian hero
                                                    dengan kartu informasi layanan pendaftaran di bawah ini.
                                                </>
                                            }
                                        />

                                        <div
                                            className={`space-y-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-4 ${
                                                form.data.announcement_feature_enabled ? 'opacity-80' : ''
                                            }`}
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <div className="text-[13px] font-bold text-[var(--text-heading)]">
                                                        Konten Kartu Pengganti di Hero Slider (Saat Pengumuman Nonaktif)
                                                    </div>
                                                    <div className="text-[11.5px] text-[var(--text-muted)]">
                                                        Ditampilkan menggantikan kotak pencarian status di sisi kanan
                                                        Hero Portal.
                                                    </div>
                                                </div>
                                                <span
                                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${
                                                        form.data.announcement_feature_enabled
                                                            ? 'bg-[#64748b]'
                                                            : 'bg-[#0ac282]'
                                                    }`}
                                                >
                                                    {form.data.announcement_feature_enabled
                                                        ? 'Cadangan (Pengumuman Aktif)'
                                                        : 'Sedang Aktif di Portal'}
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                                <div>
                                                    <label className="mb-1 block text-[12px] font-semibold">
                                                        Judul Kartu Informasi
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={form.data.hero_alt_card_title}
                                                        onChange={(e) =>
                                                            form.setData('hero_alt_card_title', e.target.value)
                                                        }
                                                        placeholder="Informasi & Layanan Pendaftaran"
                                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-1 block text-[12px] font-semibold">
                                                        Keterangan Singkat
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={form.data.hero_alt_card_subtitle}
                                                        onChange={(e) =>
                                                            form.setData('hero_alt_card_subtitle', e.target.value)
                                                        }
                                                        placeholder="Pendaftaran cepat secara online atau melalui loket sekolah."
                                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                    />
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[12px] font-semibold text-[var(--text-heading)]">
                                                        Poin Informasi Penting ({form.data.hero_alt_card_points.length}{' '}
                                                        / 6)
                                                    </span>
                                                    {form.data.hero_alt_card_points.length < 6 && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                form.setData('hero_alt_card_points', [
                                                                    ...form.data.hero_alt_card_points,
                                                                    '',
                                                                ])
                                                            }
                                                            className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#01a9ac] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-[#018e91]"
                                                        >
                                                            <Plus className="h-3 w-3" />
                                                            <span>Tambah Poin</span>
                                                        </button>
                                                    )}
                                                </div>
                                                {form.data.hero_alt_card_points.map((pt, idx) => (
                                                    <div key={idx} className="flex items-center gap-2">
                                                        <input
                                                            type="text"
                                                            value={pt}
                                                            onChange={(e) => {
                                                                const copy = [...form.data.hero_alt_card_points];
                                                                copy[idx] = e.target.value;
                                                                form.setData('hero_alt_card_points', copy);
                                                            }}
                                                            placeholder={`Poin informasi #${idx + 1}...`}
                                                            className="flex-1 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px]"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                form.setData(
                                                                    'hero_alt_card_points',
                                                                    form.data.hero_alt_card_points.filter(
                                                                        (_, i) => i !== idx,
                                                                    ),
                                                                )
                                                            }
                                                            className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1.5 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Top Announcement Ribbon */}
                                    <div className="space-y-4 rounded-[5px] border border-[var(--border-default)] p-5">
                                        <ToggleRow
                                            checked={form.data.announcement_banner_enabled}
                                            onChange={(val) => form.setData('announcement_banner_enabled', val)}
                                            label={
                                                <span className="inline-flex items-center gap-2 text-[13.5px] font-bold">
                                                    <Megaphone className="h-4 w-4 shrink-0 text-[#01a9ac]" />
                                                    <span>Tampilkan Pita Pengumuman Penting di Paling Atas Portal</span>
                                                </span>
                                            }
                                        />
                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                            <div className="sm:col-span-2">
                                                <label className="mb-1 block text-[12.5px] font-semibold">
                                                    Teks Pengumuman
                                                </label>
                                                <input
                                                    type="text"
                                                    value={form.data.announcement_banner_text}
                                                    onChange={(e) =>
                                                        form.setData('announcement_banner_text', e.target.value)
                                                    }
                                                    placeholder="Contoh: Pengumuman hasil seleksi dapat dicek mulai 5 Juli pukul 10:00 WIB."
                                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12.5px] font-semibold">
                                                    Warna Pita
                                                </label>
                                                <CustomSelect
                                                    value={form.data.announcement_banner_type}
                                                    onChange={(val) => form.setData('announcement_banner_type', val)}
                                                    options={[
                                                        { value: 'info', label: 'Informasi (Teal)' },
                                                        { value: 'success', label: 'Positif (Hijau)' },
                                                        { value: 'warning', label: 'Penting (Oranye)' },
                                                    ]}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Block Visibility Grid */}
                                    <div>
                                        <h3 className="mt-0 mb-3 text-[14px] font-bold text-[var(--text-heading)]">
                                            Bagian yang Ditampilkan pada Portal Publik
                                        </h3>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                            {(
                                                [
                                                    ['show_stats_strip', 'Kartu Statistik Singkat SPMB'],
                                                    ['show_banners_section', 'Bagian Banner Informasi & Promosi'],
                                                    ['show_spotlight_info_section', 'Blok Alur & Periode Pendaftaran'],
                                                    ['show_featured_programs_section', 'Kartu Program Unggulan'],
                                                    ['show_timeline_section', 'Linimasa Pelaksanaan SPMB'],
                                                    ['show_highlights_section', 'Kartu Keunggulan Layanan Sekolah'],
                                                    ['show_flow_section', 'Blok Alur Pendaftaran'],
                                                    ['show_waves_section', 'Jadwal Gelombang SPMB'],
                                                    ['show_quotas_section', 'Bagian Jurusan / Peminatan'],
                                                    ['show_tracks_section', 'Panduan Syarat Berkas & Bobot Seleksi'],
                                                    ['show_faq_section', 'Pertanyaan yang Sering Diajukan (FAQ)'],
                                                ] as const
                                            ).map(([field, label]) => (
                                                <ToggleRow
                                                    key={field}
                                                    checked={form.data[field]}
                                                    onChange={(val) => form.setData(field, val)}
                                                    variant="success"
                                                    size="sm"
                                                    label={<span className="text-[13px] font-semibold">{label}</span>}
                                                    className="rounded-[4px] border border-[var(--border-default)] p-3.5"
                                                />
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* TAB 5: ALUR & KEUNGGULAN */}
                            {activeTab === 'flow' && (
                                <div className="space-y-8">
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <h3 className="m-0 text-[14.5px] font-bold text-[var(--text-heading)]">
                                                Langkah Alur Pendaftaran ({form.data.flow_steps.length})
                                            </h3>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    form.setData('flow_steps', [
                                                        ...form.data.flow_steps,
                                                        { title: '', description: '' },
                                                    ])
                                                }
                                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                <span>Tambah Langkah</span>
                                            </button>
                                        </div>
                                        <div className="space-y-3">
                                            {form.data.flow_steps.map((step, idx) => (
                                                <div
                                                    key={idx}
                                                    className="grid grid-cols-1 gap-3 rounded-[4px] border border-[var(--border-default)] p-3.5 sm:grid-cols-12"
                                                >
                                                    <div className="sm:col-span-4">
                                                        <label className="mb-1 block text-[11.5px] font-semibold">
                                                            Langkah #{idx + 1}
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={step.title}
                                                            onChange={(e) => {
                                                                const copy = [...form.data.flow_steps];
                                                                copy[idx] = { ...step, title: e.target.value };
                                                                form.setData('flow_steps', copy);
                                                            }}
                                                            placeholder="Judul langkah..."
                                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px]"
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-7">
                                                        <label className="mb-1 block text-[11.5px] font-semibold">
                                                            Keterangan
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={step.description}
                                                            onChange={(e) => {
                                                                const copy = [...form.data.flow_steps];
                                                                copy[idx] = { ...step, description: e.target.value };
                                                                form.setData('flow_steps', copy);
                                                            }}
                                                            placeholder="Penjelasan singkat..."
                                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px]"
                                                        />
                                                    </div>
                                                    <div className="flex items-end justify-end sm:col-span-1">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                form.setData(
                                                                    'flow_steps',
                                                                    form.data.flow_steps.filter((_, i) => i !== idx),
                                                                )
                                                            }
                                                            className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-2 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="space-y-3 border-t border-[var(--border-default)] pt-6">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <h3 className="m-0 text-[14.5px] font-bold text-[var(--text-heading)]">
                                                Kartu Keunggulan Sekolah ({form.data.highlights.length})
                                            </h3>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    form.setData('highlights', [
                                                        ...form.data.highlights,
                                                        { title: '', description: '', icon: 'sparkles' },
                                                    ])
                                                }
                                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#0ac282] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                <span>Tambah Keunggulan</span>
                                            </button>
                                        </div>
                                        <div className="space-y-3">
                                            {form.data.highlights.map((item, idx) => (
                                                <div
                                                    key={idx}
                                                    className="grid grid-cols-1 gap-3 rounded-[4px] border border-[var(--border-default)] p-3.5 sm:grid-cols-12"
                                                >
                                                    <div className="sm:col-span-3">
                                                        <label className="mb-1 block text-[11.5px] font-semibold">
                                                            Ikon Kartu
                                                        </label>
                                                        <CustomSelect
                                                            value={item.icon ?? 'sparkles'}
                                                            onChange={(val) => {
                                                                const copy = [...form.data.highlights];
                                                                copy[idx] = { ...item, icon: val };
                                                                form.setData('highlights', copy);
                                                            }}
                                                            options={HIGHLIGHT_ICON_OPTIONS}
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-3">
                                                        <label className="mb-1 block text-[11.5px] font-semibold">
                                                            Judul Keunggulan
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={item.title}
                                                            onChange={(e) => {
                                                                const copy = [...form.data.highlights];
                                                                copy[idx] = { ...item, title: e.target.value };
                                                                form.setData('highlights', copy);
                                                            }}
                                                            placeholder="Judul keunggulan..."
                                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-5">
                                                        <label className="mb-1 block text-[11.5px] font-semibold">
                                                            Deskripsi
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={item.description}
                                                            onChange={(e) => {
                                                                const copy = [...form.data.highlights];
                                                                copy[idx] = { ...item, description: e.target.value };
                                                                form.setData('highlights', copy);
                                                            }}
                                                            placeholder="Deskripsi keunggulan..."
                                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                        />
                                                    </div>
                                                    <div className="flex items-end justify-end sm:col-span-1">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                form.setData(
                                                                    'highlights',
                                                                    form.data.highlights.filter((_, i) => i !== idx),
                                                                )
                                                            }
                                                            className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-2 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* TAB 6: HELPDESK WA, FAQ & KONTAK */}
                            {activeTab === 'faq' && (
                                <div className="space-y-6">
                                    {/* Helpdesk WhatsApp Config Card */}
                                    <div className="space-y-4 rounded-[5px] border border-[#25D366]/45 bg-[#25D366]/[0.04] p-5">
                                        <ToggleRow
                                            checked={form.data.helpdesk_enabled}
                                            onChange={(val) => form.setData('helpdesk_enabled', val)}
                                            variant="success"
                                            label={
                                                <span className="inline-flex items-center gap-2.5 text-[14px] font-bold text-[var(--text-heading)]">
                                                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#25D366] text-white">
                                                        <WhatsAppIcon className="h-4 w-4" />
                                                    </span>
                                                    <span>Aktifkan Widget Helpdesk WhatsApp Mengambang di Portal</span>
                                                </span>
                                            }
                                        />

                                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                            <div>
                                                <label className="mb-1 block text-[12.5px] font-semibold">
                                                    Judul Panel Helpdesk
                                                </label>
                                                <input
                                                    type="text"
                                                    value={form.data.helpdesk_title}
                                                    onChange={(e) => form.setData('helpdesk_title', e.target.value)}
                                                    placeholder="Helpdesk Panitia SPMB"
                                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12.5px] font-semibold">
                                                    Nomor WhatsApp Helpdesk
                                                </label>
                                                <NumericInput
                                                    maxLength={15}
                                                    value={form.data.helpdesk_whatsapp}
                                                    onChange={(digits) => form.setData('helpdesk_whatsapp', digits)}
                                                    placeholder="0812xxxxxxxx (angka saja)"
                                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                                />
                                                {form.errors.helpdesk_whatsapp && (
                                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                        {form.errors.helpdesk_whatsapp}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="md:col-span-2">
                                                <label className="mb-1 block text-[12.5px] font-semibold">
                                                    Keterangan Singkat Helpdesk
                                                </label>
                                                <input
                                                    type="text"
                                                    value={form.data.helpdesk_subtitle}
                                                    onChange={(e) => form.setData('helpdesk_subtitle', e.target.value)}
                                                    placeholder="Tanyakan jadwal, jalur seleksi, atau kendala pengisian formulir kepada panitia."
                                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                                />
                                            </div>
                                            <div className="md:col-span-2">
                                                <label className="mb-1 block text-[12.5px] font-semibold">
                                                    Pesan Pembuka Otomatis WhatsApp
                                                </label>
                                                <input
                                                    type="text"
                                                    value={form.data.helpdesk_prefill_message}
                                                    onChange={(e) =>
                                                        form.setData('helpdesk_prefill_message', e.target.value)
                                                    }
                                                    placeholder="Halo Panitia SPMB, saya ingin menanyakan informasi pendaftaran murid baru."
                                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* FAQ Editor */}
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <h3 className="m-0 text-[14.5px] font-bold text-[var(--text-heading)]">
                                                    Daftar Pertanyaan & Jawaban (FAQ) ({form.data.faq_items.length}/15)
                                                </h3>
                                                <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                                                    Gunakan tombol contoh untuk menambahkan pertanyaan umum SPMB yang
                                                    belum ada (tidak menimpa daftar yang sudah Anda tulis).
                                                </p>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <button
                                                    type="button"
                                                    disabled={form.data.faq_items.length >= 15}
                                                    onClick={handleLoadRecommendedFaqs}
                                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border border-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    <Wand2 className="h-3.5 w-3.5" />
                                                    <span>Tambah Contoh FAQ SPMB</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={form.data.faq_items.length >= 15}
                                                    onClick={() =>
                                                        form.setData('faq_items', [
                                                            ...form.data.faq_items,
                                                            { question: '', answer: '' },
                                                        ])
                                                    }
                                                    className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    <span>Tambah FAQ</span>
                                                </button>
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            {form.data.faq_items.map((faq, idx) => (
                                                <div
                                                    key={idx}
                                                    className="space-y-2.5 rounded-[4px] border border-[var(--border-default)] p-4"
                                                >
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="text-[12px] font-bold text-[#01a9ac]">
                                                                FAQ #{idx + 1}
                                                            </span>
                                                            {!form.data.announcement_feature_enabled &&
                                                                isAnnouncementFaqItem(faq) && (
                                                                    <span className="rounded-full bg-[#fe9365]/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#c85620] dark:text-[#ffb08d]">
                                                                        Disembunyikan di portal saat Pengumuman nonaktif
                                                                    </span>
                                                                )}
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                form.setData(
                                                                    'faq_items',
                                                                    form.data.faq_items.filter((_, i) => i !== idx),
                                                                )
                                                            }
                                                            className="cursor-pointer rounded-[2px] border border-[#fe5d70] px-2 py-1 text-[11px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                        >
                                                            Hapus
                                                        </button>
                                                    </div>
                                                    <input
                                                        type="text"
                                                        value={faq.question}
                                                        onChange={(e) => {
                                                            const copy = [...form.data.faq_items];
                                                            copy[idx] = { ...faq, question: e.target.value };
                                                            form.setData('faq_items', copy);
                                                        }}
                                                        placeholder="Pertanyaan calon murid / orang tua..."
                                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] font-semibold"
                                                    />
                                                    <textarea
                                                        rows={2}
                                                        value={faq.answer}
                                                        onChange={(e) => {
                                                            const copy = [...form.data.faq_items];
                                                            copy[idx] = { ...faq, answer: e.target.value };
                                                            form.setData('faq_items', copy);
                                                        }}
                                                        placeholder="Jawaban resmi panitia..."
                                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Footer & Service Hours */}
                                    <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-default)] pt-5 md:grid-cols-2">
                                        <div>
                                            <label className="mb-1 block text-[13px] font-semibold">
                                                Jam Layanan Panitia
                                            </label>
                                            <input
                                                type="text"
                                                value={form.data.contact_hours}
                                                onChange={(e) => form.setData('contact_hours', e.target.value)}
                                                placeholder="Senin – Jumat, 08:00 – 15:00 WIB"
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[13px] font-semibold">
                                                Nomor WhatsApp / Telepon Layanan
                                            </label>
                                            <NumericInput
                                                maxLength={15}
                                                value={form.data.contact_whatsapp}
                                                onChange={(digits) => form.setData('contact_whatsapp', digits)}
                                                placeholder="0812xxxxxxxx (angka saja)"
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                            />
                                            {form.errors.contact_whatsapp && (
                                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                    {form.errors.contact_whatsapp}
                                                </p>
                                            )}
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="mb-1 block text-[13px] font-semibold">
                                                Catatan Footer Portal
                                            </label>
                                            <input
                                                type="text"
                                                value={form.data.footer_note}
                                                onChange={(e) => form.setData('footer_note', e.target.value)}
                                                placeholder="Portal Resmi Sistem Pendaftaran Murid Baru"
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px]"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'location' && (
                                <PortalMapCmsTab
                                    values={{
                                        map_enabled: form.data.map_enabled,
                                        map_title: form.data.map_title,
                                        map_subtitle: form.data.map_subtitle,
                                        map_address_override: form.data.map_address_override,
                                        map_landmark_note: form.data.map_landmark_note,
                                        map_embed_url: form.data.map_embed_url,
                                        map_directions_url: form.data.map_directions_url,
                                        map_latitude: form.data.map_latitude,
                                        map_longitude: form.data.map_longitude,
                                    }}
                                    errors={{
                                        map_title: form.errors.map_title,
                                        map_embed_url: form.errors.map_embed_url,
                                        map_directions_url: form.errors.map_directions_url,
                                        map_latitude: form.errors.map_latitude,
                                        map_longitude: form.errors.map_longitude,
                                    }}
                                    schoolName={school.school_name}
                                    fallbackAddress={
                                        portalMap?.display_address && !portalMap?.address_override
                                            ? portalMap.display_address
                                            : null
                                    }
                                    contactHours={form.data.contact_hours || portalContent.contact_hours}
                                    onChange={(key, value) => form.setData((prev) => ({ ...prev, [key]: value }))}
                                />
                            )}

                            {activeTab === 'seo' && (
                                <PortalSeoCmsTab
                                    values={{
                                        seo_meta_title: form.data.seo_meta_title,
                                        seo_meta_description: form.data.seo_meta_description,
                                        seo_meta_keywords: form.data.seo_meta_keywords,
                                        seo_og_title: form.data.seo_og_title,
                                        seo_og_description: form.data.seo_og_description,
                                        seo_og_image_alt: form.data.seo_og_image_alt,
                                        seo_twitter_card: form.data.seo_twitter_card,
                                        seo_twitter_site: form.data.seo_twitter_site,
                                        seo_site_url_override: form.data.seo_site_url_override,
                                        seo_allow_indexing: form.data.seo_allow_indexing,
                                        seo_enable_faq_schema: form.data.seo_enable_faq_schema,
                                        seo_google_site_verification: form.data.seo_google_site_verification,
                                        seo_bing_site_verification: form.data.seo_bing_site_verification,
                                    }}
                                    errors={{
                                        seo_twitter_site: form.errors.seo_twitter_site,
                                        seo_site_url_override: form.errors.seo_site_url_override,
                                        seo_google_site_verification: form.errors.seo_google_site_verification,
                                        seo_bing_site_verification: form.errors.seo_bing_site_verification,
                                    }}
                                    seoMeta={portalSeo}
                                    schoolName={school.school_name}
                                    appName={school.app_name}
                                    schoolLogoUrl={school.school_logo_url}
                                    fallbackHeroSubtitle={form.data.hero_subtitle}
                                    fallbackBannerUrl={
                                        bannerUrl || slides.find((s) => s.is_active && s.image_url)?.image_url || null
                                    }
                                    onChange={(key, value) => form.setData((prev) => ({ ...prev, [key]: value }))}
                                />
                            )}

                            <div className="flex justify-end border-t border-[var(--border-default)] pt-5">
                                <button
                                    type="submit"
                                    disabled={form.processing}
                                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-6 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:opacity-60"
                                >
                                    <Save className="h-4 w-4" />
                                    <span>{form.processing ? 'Menyimpan...' : 'Simpan Perubahan Portal'}</span>
                                </button>
                            </div>
                        </form>
                    )}
                </AdmintyCard>
            </div>

            {/* Modal Tambah / Edit Slide Hero */}
            <AppModal
                open={slideModalOpen}
                onClose={() => setSlideModalOpen(false)}
                title={editingSlide ? 'Ubah Slide Hero' : 'Tambah Slide Hero Baru'}
                subtitle="Sesuaikan teks, tema visual, urutan, dan tombol aksi dengan pratinjau langsung."
                size="lg"
            >
                <form onSubmit={handleSubmitSlide} noValidate className="space-y-4">
                    {/* Live 16:9 Hero Slide Preview */}
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11.5px] font-bold tracking-wide text-[var(--text-muted)] uppercase">
                                Pratinjau Langsung Slide
                            </span>
                            <button
                                type="button"
                                onClick={() => setTemplateModalMode('fill_form')}
                                className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#01a9ac]/50 px-2.5 py-1 text-[11.5px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                            >
                                <Wand2 className="h-3 w-3" />
                                <span>Isi dari Template</span>
                            </button>
                        </div>
                        <div className="relative overflow-hidden rounded-[6px] border border-[var(--border-default)] bg-[#121c2d] p-4 text-white sm:p-5">
                            <HeroSlideVisualBackground
                                themePreset={slideForm.data.theme_preset}
                                imageUrl={editingSlide?.image_url ?? null}
                                compact
                            />
                            <div className="relative z-10 space-y-2">
                                {slideForm.data.badge && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wide uppercase backdrop-blur-xs">
                                        <Sparkles className="h-3 w-3 text-[#0df3a3]" />
                                        <span>{slideForm.data.badge}</span>
                                    </span>
                                )}
                                <h4 className="m-0 line-clamp-2 text-[17px] leading-snug font-extrabold text-white sm:text-[19px]">
                                    {slideForm.data.title.trim() || 'Judul Utama Slide Hero'}
                                </h4>
                                <p className="m-0 line-clamp-2 max-w-xl text-[12px] leading-relaxed text-white/85">
                                    {slideForm.data.subtitle.trim() ||
                                        'Keterangan singkat yang menjelaskan keunggulan atau ajakan mendaftar bagi calon murid.'}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    {slideForm.data.cta_primary_label && slideForm.data.cta_primary_url && (
                                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-gradient-to-r from-[#0ac282] to-[#01a9ac] px-3 py-1.5 text-[11.5px] font-bold text-white shadow-xs">
                                            <span>{slideForm.data.cta_primary_label}</span>
                                            <ArrowRight className="h-3 w-3" />
                                        </span>
                                    )}
                                    {slideForm.data.cta_secondary_label && slideForm.data.cta_secondary_url && (
                                        <span className="inline-flex items-center rounded-[6px] border border-white/35 bg-white/12 px-3 py-1.5 text-[11.5px] font-semibold text-white">
                                            {slideForm.data.cta_secondary_label}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Quick 8-Theme Visual Swatch Picker */}
                        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                            {HERO_SLIDE_THEME_LIST.map((themeItem) => {
                                const selected = slideForm.data.theme_preset === themeItem.key;
                                return (
                                    <button
                                        key={themeItem.key}
                                        type="button"
                                        onClick={() => slideForm.setData('theme_preset', themeItem.key)}
                                        title={themeItem.label}
                                        className={`flex cursor-pointer flex-col items-center gap-1 rounded-[4px] border p-1.5 text-center transition-all ${
                                            selected
                                                ? 'border-[#01a9ac] bg-[#01a9ac]/10 ring-1 ring-[#01a9ac]'
                                                : 'border-[var(--border-default)] hover:border-[#01a9ac]/60'
                                        }`}
                                    >
                                        <span
                                            className="h-4 w-full rounded-[2px]"
                                            style={{ background: themeItem.swatch }}
                                        />
                                        <span className="w-full truncate text-[9.5px] font-semibold text-[var(--text-primary)]">
                                            {themeItem.shortLabel.split(' ')[0]}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Lencana / Tag Atas</label>
                            <input
                                type="text"
                                value={slideForm.data.badge}
                                onChange={(e) => slideForm.setData('badge', e.target.value)}
                                placeholder="Contoh: SPMB TA 2027/2028"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Tema Warna / Overlay</label>
                            <CustomSelect
                                value={slideForm.data.theme_preset}
                                onChange={(val) => slideForm.setData('theme_preset', val)}
                                options={HERO_SLIDE_THEME_OPTIONS}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-[12.5px] font-semibold">Judul Utama Slide *</label>
                            <input
                                type="text"
                                required
                                value={slideForm.data.title}
                                onChange={(e) => slideForm.setData('title', e.target.value)}
                                placeholder="Contoh: Penerimaan Murid Baru Tahun Ajaran 2027/2028"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {slideForm.errors.title && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{slideForm.errors.title}</p>
                            )}
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-[12.5px] font-semibold">Subjudul / Keterangan</label>
                            <textarea
                                rows={3}
                                value={slideForm.data.subtitle}
                                onChange={(e) => slideForm.setData('subtitle', e.target.value)}
                                placeholder="Keterangan singkat yang mengajak calon murid mendaftar..."
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Label Tombol Utama</label>
                            <input
                                type="text"
                                value={slideForm.data.cta_primary_label}
                                onChange={(e) => slideForm.setData('cta_primary_label', e.target.value)}
                                placeholder="Daftar Sekarang"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Tujuan Tombol Utama</label>
                            <CustomSelect
                                value={slideForm.data.cta_primary_url}
                                onChange={(val) => slideForm.setData('cta_primary_url', val)}
                                options={SAFE_CTA_URL_OPTIONS}
                            />
                            {slideForm.errors.cta_primary_url && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                    {slideForm.errors.cta_primary_url}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Label Tombol Sekunder</label>
                            <input
                                type="text"
                                value={slideForm.data.cta_secondary_label}
                                onChange={(e) => slideForm.setData('cta_secondary_label', e.target.value)}
                                placeholder="Cek Pengumuman"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Tujuan Tombol Sekunder</label>
                            <CustomSelect
                                value={slideForm.data.cta_secondary_url}
                                onChange={(val) => slideForm.setData('cta_secondary_url', val)}
                                options={SAFE_CTA_URL_OPTIONS}
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Urutan Tampil</label>
                            <input
                                type="number"
                                min={0}
                                max={999}
                                value={slideForm.data.sort_order}
                                onChange={(e) => slideForm.setData('sort_order', Number(e.target.value) || 0)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                        <div className="flex items-end">
                            <ToggleRow
                                checked={slideForm.data.is_active}
                                onChange={(val) => slideForm.setData('is_active', val)}
                                variant="success"
                                label={<span className="text-[13px] font-semibold">Tampilkan Slide di Portal</span>}
                                className="w-full rounded-[4px] border border-[var(--border-default)] px-3.5 py-2"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            onClick={() => setSlideModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold text-[var(--text-muted)]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={slideForm.processing}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                        >
                            <Save className="h-4 w-4" />
                            <span>{slideForm.processing ? 'Menyimpan...' : 'Simpan Slide'}</span>
                        </button>
                    </div>
                </form>
            </AppModal>

            <HeroSlideTemplateModal
                open={templateModalMode !== 'closed'}
                onClose={() => setTemplateModalMode('closed')}
                context={heroTemplateContext}
                currentSlideCount={slides.length}
                insertingId={insertingTemplateId}
                mode={templateModalMode === 'fill_form' ? 'fill_form' : 'gallery'}
                onCustomize={handleCustomizeFromTemplate}
                onQuickInsert={handleQuickInsertTemplate}
            />

            {/* Modal Tambah / Edit Banner Informasi */}
            <AppModal
                open={bannerModalOpen}
                onClose={() => setBannerModalOpen(false)}
                title={editingBanner ? 'Ubah Banner Informasi' : 'Tambah Banner Informasi Baru'}
                subtitle="Sesuaikan isi informasi, warna aksen, urutan, serta tombol aksi dengan pratinjau langsung."
                size="lg"
            >
                <form onSubmit={handleSubmitBanner} noValidate className="space-y-4">
                    {/* Live Banner Card Preview */}
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11.5px] font-bold tracking-wide text-[var(--text-muted)] uppercase">
                                Pratinjau Langsung Banner
                            </span>
                            <button
                                type="button"
                                onClick={() => setBannerTemplateModalMode('fill_form')}
                                className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#01a9ac]/50 px-2.5 py-1 text-[11.5px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                            >
                                <Wand2 className="h-3 w-3" />
                                <span>Isi dari Template</span>
                            </button>
                        </div>

                        {(() => {
                            const previewAccent = resolveBannerAccentTheme(bannerForm.data.accent_theme);
                            return (
                                <div className="grid grid-cols-1 overflow-hidden rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-card)] sm:grid-cols-12">
                                    <div className="relative min-h-[120px] overflow-hidden sm:col-span-5">
                                        <BannerVisualHeader
                                            accentTheme={bannerForm.data.accent_theme}
                                            imageUrl={editingBanner?.image_url ?? null}
                                            alt={bannerForm.data.title || 'Pratinjau Banner'}
                                            badge={bannerForm.data.badge || null}
                                            variant="card"
                                        />
                                    </div>
                                    <div className="flex flex-col justify-center p-4 sm:col-span-7">
                                        <h4 className="m-0 line-clamp-2 text-[15px] leading-snug font-bold text-[var(--text-heading)]">
                                            {bannerForm.data.title.trim() || 'Judul Banner Informasi'}
                                        </h4>
                                        <p className="mt-1 mb-0 line-clamp-2 text-[12px] leading-relaxed text-[var(--text-muted)]">
                                            {bannerForm.data.description.trim() ||
                                                'Ringkasan singkat informasi penting untuk calon murid dan orang tua.'}
                                        </p>
                                        {bannerForm.data.cta_label && bannerForm.data.cta_url && (
                                            <span
                                                className={`mt-2.5 inline-flex items-center gap-1 text-[12px] font-bold ${previewAccent.ctaClass}`}
                                            >
                                                <span>{bannerForm.data.cta_label}</span>
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </span>
                                        )}
                                    </div>
                                </div>
                            );
                        })()}

                        {/* Quick 8-Accent Visual Swatch Picker */}
                        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                            {BANNER_ACCENT_LIST.map((accentItem) => {
                                const selected = bannerForm.data.accent_theme === accentItem.key;
                                return (
                                    <button
                                        key={accentItem.key}
                                        type="button"
                                        onClick={() => bannerForm.setData('accent_theme', accentItem.key)}
                                        title={accentItem.label}
                                        className={`flex cursor-pointer flex-col items-center gap-1 rounded-[4px] border p-1.5 text-center transition-all ${
                                            selected
                                                ? 'border-[#01a9ac] bg-[#01a9ac]/10 ring-1 ring-[#01a9ac]'
                                                : 'border-[var(--border-default)] hover:border-[#01a9ac]/60'
                                        }`}
                                    >
                                        <span
                                            className="h-4 w-full rounded-[2px]"
                                            style={{ background: accentItem.swatch }}
                                        />
                                        <span className="w-full truncate text-[9.5px] font-semibold text-[var(--text-primary)]">
                                            {accentItem.shortLabel}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Lencana Kategori</label>
                            <input
                                type="text"
                                value={bannerForm.data.badge}
                                onChange={(e) => bannerForm.setData('badge', e.target.value)}
                                placeholder="Contoh: Bebas Biaya / Beasiswa"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Warna Aksen Banner</label>
                            <CustomSelect
                                value={bannerForm.data.accent_theme}
                                onChange={(val) => bannerForm.setData('accent_theme', val)}
                                options={BANNER_ACCENT_THEME_OPTIONS}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-[12.5px] font-semibold">Judul Banner *</label>
                            <input
                                type="text"
                                required
                                value={bannerForm.data.title}
                                onChange={(e) => bannerForm.setData('title', e.target.value)}
                                placeholder="Contoh: Pendaftaran Gelombang 1 Gratis (Rp 0)"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                            {bannerForm.errors.title && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{bannerForm.errors.title}</p>
                            )}
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-[12.5px] font-semibold">Deskripsi Singkat</label>
                            <textarea
                                rows={3}
                                value={bannerForm.data.description}
                                onChange={(e) => bannerForm.setData('description', e.target.value)}
                                placeholder="Ringkasan informasi penting pada banner..."
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Label Tombol Aksi</label>
                            <input
                                type="text"
                                value={bannerForm.data.cta_label}
                                onChange={(e) => bannerForm.setData('cta_label', e.target.value)}
                                placeholder="Daftar Sekarang"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Tujuan Tombol Aksi</label>
                            <CustomSelect
                                value={bannerForm.data.cta_url}
                                onChange={(val) => bannerForm.setData('cta_url', val)}
                                options={SAFE_CTA_URL_OPTIONS}
                            />
                            {bannerForm.errors.cta_url && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{bannerForm.errors.cta_url}</p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">Urutan Tampil</label>
                            <input
                                type="number"
                                min={0}
                                max={999}
                                value={bannerForm.data.sort_order}
                                onChange={(e) => bannerForm.setData('sort_order', Number(e.target.value) || 0)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                        <div className="flex items-end">
                            <ToggleRow
                                checked={bannerForm.data.is_active}
                                onChange={(val) => bannerForm.setData('is_active', val)}
                                variant="success"
                                label={<span className="text-[13px] font-semibold">Tampilkan Banner di Portal</span>}
                                className="w-full rounded-[4px] border border-[var(--border-default)] px-3.5 py-2"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            onClick={() => setBannerModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold text-[var(--text-muted)]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={bannerForm.processing}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                        >
                            <Save className="h-4 w-4" />
                            <span>{bannerForm.processing ? 'Menyimpan...' : 'Simpan Banner'}</span>
                        </button>
                    </div>
                </form>
            </AppModal>

            <PortalBannerTemplateModal
                open={bannerTemplateModalMode !== 'closed'}
                onClose={() => setBannerTemplateModalMode('closed')}
                context={bannerTemplateContext}
                currentBannerCount={banners.length}
                insertingId={insertingBannerTemplateId}
                mode={bannerTemplateModalMode === 'fill_form' ? 'fill_form' : 'gallery'}
                onCustomize={handleCustomizeBannerFromTemplate}
                onQuickInsert={handleQuickInsertBannerTemplate}
            />
        </>
    );
}
