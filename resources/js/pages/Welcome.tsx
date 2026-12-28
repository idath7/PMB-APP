import { Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Award,
    BookOpen,
    CalendarRange,
    CheckCircle2,
    ChevronDown,
    Clock,
    Compass,
    FileCheck2,
    GraduationCap,
    HelpCircle,
    LayoutGrid,
    Mail,
    MapPin,
    Megaphone,
    Search,
    ShieldCheck,
    Sparkles,
    Table2,
    UserCheck,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { PortalCustomFontStyle } from '../components/portal/PortalCustomFontStyle';
import { PortalFeaturedPrograms } from '../components/portal/PortalFeaturedPrograms';
import { PortalHelpdeskWidget } from '../components/portal/PortalHelpdeskWidget';
import { PortalHeroSlider } from '../components/portal/PortalHeroSlider';
import { PortalLocationSection } from '../components/portal/PortalLocationSection';
import { PortalNavbar } from '../components/portal/PortalNavbar';
import type { PortalNavLinkItem } from '../components/portal/PortalNavbar';
import { PortalPromoBanners } from '../components/portal/PortalPromoBanners';
import { PortalSpotlightSection } from '../components/portal/PortalSpotlightSection';
import { PortalTimeline } from '../components/portal/PortalTimeline';
import { SocialPlatformIcon, WhatsAppIcon, buildWhatsAppUrl } from '../components/ui/BrandIcons';
import { useDateFormat } from '../lib/datetime';
import { getPortalTypographyStyle } from '../lib/portalTheme';
import type {
    PortalBannerItem,
    PortalChromeData,
    PortalContentData,
    PortalFeaturedProgramsData,
    PortalHeroAltCardData,
    PortalMapData,
    PortalSlideItem,
    PortalSpotlightData,
    PortalTimelineItem,
    SharedProps,
} from '../types/spmb';

interface SchoolDetail {
    school_name: string;
    school_level: string;
    npsn: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
    payment_module_enabled: boolean;
}

interface AcademicYearInfo {
    id: number;
    name: string;
    description: string | null;
}

interface WaveInfo {
    id: number;
    code: string;
    name: string;
    registration_start_date: string;
    registration_end_date: string;
    announcement_date: string | null;
    reregistration_start_date: string | null;
    reregistration_end_date: string | null;
    is_paid_registration: boolean;
    registration_fee: string;
    status: string;
}

interface MajorInfo {
    id: number;
    code: string;
    name: string;
    description: string | null;
    total_quota: number;
}

interface DocReqInfo {
    id: number;
    code: string;
    label: string;
    description: string | null;
    is_required: boolean;
    allowed_mimes: string;
    max_size_kb: number;
}

interface ScoringInfo {
    id: number;
    code: string;
    label: string;
    weight_percent: string;
    tie_breaker_priority: number;
}

interface PublicTrackInfo {
    id: number;
    code: string;
    name: string;
    description: string | null;
    max_major_choices: number;
    allow_second_choice_spillover: boolean;
    is_free_override: boolean;
    wave_ids?: number[];
    documents: DocReqInfo[];
    scoring_components: ScoringInfo[];
}

interface QuotaInfo {
    wave_id: number;
    track_id: number;
    major_id: number;
    quota: number;
}

interface WelcomeProps {
    schoolDetail: SchoolDetail;
    portalContent: PortalContentData;
    portalChrome: PortalChromeData;
    portalMap?: PortalMapData;
    timelineItems: PortalTimelineItem[];
    spotlightInfo: PortalSpotlightData;
    featuredPrograms: PortalFeaturedProgramsData;
    heroAltCard?: PortalHeroAltCardData;
    announcementEnabled?: boolean;
    allowBlankFormDownload?: boolean;
    slides: PortalSlideItem[];
    banners: PortalBannerItem[];
    activeYear: AcademicYearInfo | null;
    waves: WaveInfo[];
    majors: MajorInfo[];
    tracks: PublicTrackInfo[];
    quotas: QuotaInfo[];
}

function renderHighlightIcon(iconName: string | null | undefined) {
    switch (iconName) {
        case 'shield':
            return <ShieldCheck className="h-5 w-5" />;
        case 'award':
            return <Award className="h-5 w-5" />;
        case 'graduation':
            return <GraduationCap className="h-5 w-5" />;
        case 'book':
            return <BookOpen className="h-5 w-5" />;
        case 'users':
            return <Users className="h-5 w-5" />;
        case 'clock':
            return <Clock className="h-5 w-5" />;
        case 'check':
            return <CheckCircle2 className="h-5 w-5" />;
        default:
            return <Sparkles className="h-5 w-5" />;
    }
}

function MiniSparkline({ bars }: { bars: [number, number, number, number, number] }) {
    return (
        <svg width="52" height="34" viewBox="0 0 54 38" fill="none" aria-hidden="true" className="shrink-0 opacity-90">
            {bars.map((pct, idx) => {
                const clamped = Math.max(18, Math.min(100, pct));
                const height = Math.round((clamped / 100) * 34);
                const y = 36 - height;
                return (
                    <rect
                        key={idx}
                        x={idx * 11 + 1}
                        y={y}
                        width="6"
                        height={height}
                        rx="1.5"
                        fill="#FFFFFF"
                        fillOpacity="0.88"
                        className="spmb-kpi-bar"
                        style={{ animationDelay: `${idx * 65}ms` }}
                    />
                );
            })}
        </svg>
    );
}

const HIGHLIGHT_COLORS = [
    { bg: 'bg-[#01a9ac]/12 text-[#01a9ac]', ring: 'hover:border-[#01a9ac]/50' },
    { bg: 'bg-[#0ac282]/12 text-[#0ac282]', ring: 'hover:border-[#0ac282]/50' },
    { bg: 'bg-[#fe9365]/15 text-[#e66f3d]', ring: 'hover:border-[#fe9365]/50' },
    { bg: 'bg-[#2dcee3]/15 text-[#19a7ba]', ring: 'hover:border-[#2dcee3]/50' },
];

const MAJOR_ACCENTS = [
    'from-[#01a9ac] to-[#0ac282]',
    'from-[#404E67] to-[#01a9ac]',
    'from-[#fe9365] to-[#fe5d70]',
    'from-[#19a7ba] to-[#404E67]',
];

export default function Welcome({
    schoolDetail,
    portalContent,
    portalChrome,
    portalMap,
    timelineItems,
    spotlightInfo,
    featuredPrograms,
    heroAltCard,
    announcementEnabled,
    allowBlankFormDownload = false,
    slides,
    banners,
    activeYear,
    waves,
    majors,
    tracks,
    quotas,
}: WelcomeProps) {
    const { auth, school } = usePage<SharedProps>().props;
    const { formatDateLong, formatDateRange } = useDateFormat();

    const [activeTrackId, setActiveTrackId] = useState<number>(tracks[0]?.id ?? 0);
    const [quotaView, setQuotaView] = useState<'cards' | 'table'>('cards');
    const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
    const [announcementDismissed, setAnnouncementDismissed] = useState(false);

    // Privacy rule: only applicants get a portal button; admin panel is strictly private.
    const isApplicant = auth.user?.user_type === 'applicant';
    const isAnnouncementEnabled = announcementEnabled ?? portalChrome.announcement_feature_enabled ?? true;
    const selectionEnabled = school.admission_config?.selection_module_enabled ?? false;
    const reregistrationEnabled = school.admission_config?.reregistration_module_enabled ?? true;
    const majorSelectionEnabled = school.admission_config?.major_selection_enabled ?? true;

    const showQuotaCapacity = portalContent.show_quota_capacity;
    const isColorfulStats = portalContent.stats_card_style !== 'solid';

    const openWave = waves.find((w) => w.status === 'open') ?? waves[0] ?? null;
    const selectedTrack = useMemo(
        () => tracks.find((t) => t.id === activeTrackId) ?? tracks[0] ?? null,
        [tracks, activeTrackId],
    );

    const quotaLookup = useMemo(() => {
        const map = new Map<string, number>();
        for (const q of quotas) {
            map.set(`${q.track_id}:${q.major_id}`, q.quota);
        }
        return map;
    }, [quotas]);

    const totalCapacity = useMemo(() => majors.reduce((s, m) => s + m.total_quota, 0), [majors]);
    const flowSteps = portalContent.flow_steps_json ?? [];
    const highlights = portalContent.highlights_json ?? [];
    const faqItems = portalContent.faq_items_json ?? [];

    const typographyStyle = useMemo(
        () =>
            getPortalTypographyStyle(
                portalChrome.typography ?? portalChrome.portal_font_family,
                portalChrome.portal_font_scale,
            ),
        [portalChrome.typography, portalChrome.portal_font_family, portalChrome.portal_font_scale],
    );

    const footerWaPhone = portalChrome.topbar_whatsapp || portalContent.contact_whatsapp || schoolDetail.phone;
    const footerWaHref = buildWhatsAppUrl(footerWaPhone, portalChrome.helpdesk_prefill_message);

    const navLinks = useMemo<PortalNavLinkItem[]>(() => {
        const links: PortalNavLinkItem[] = [{ label: 'Beranda', href: '#beranda' }];
        if (portalContent.show_banners_section && banners.length > 0) {
            links.push({ label: 'Sorotan', href: '#banner' });
        }
        if (portalContent.show_timeline_section && timelineItems.length > 0) {
            links.push({ label: 'Linimasa', href: '#linimasa' });
        }
        if (portalContent.show_waves_section && waves.length > 0) {
            links.push({ label: 'Jadwal', href: '#jadwal' });
        }
        if (portalContent.show_quotas_section && majors.length > 0) {
            links.push({ label: 'Jurusan', href: '#jurusan' });
        }
        if (portalContent.show_tracks_section && tracks.length > 0) {
            links.push({ label: 'Jalur', href: '#jalur' });
        }
        if (portalContent.show_faq_section && faqItems.length > 0) {
            links.push({ label: 'FAQ', href: '#faq' });
        }
        return links;
    }, [
        portalContent,
        banners.length,
        timelineItems.length,
        waves.length,
        majors.length,
        tracks.length,
        faqItems.length,
    ]);

    const announcementTone =
        portalContent.announcement_banner_type === 'success'
            ? 'from-[#079665] to-[#0ac282]'
            : portalContent.announcement_banner_type === 'warning'
              ? 'from-[#e56b38] to-[#fe9365]'
              : 'from-[#018689] to-[#01a9ac]';

    const statsCards = useMemo(() => {
        const list: {
            key: string;
            label: string;
            value: string | number;
            tag: string;
            icon: typeof Users;
            gradient: string;
            solidIconBg: string;
            solidTagColor: string;
            solidHoverBorder: string;
            bars: [number, number, number, number, number];
        }[] = [];

        if (showQuotaCapacity) {
            list.push({
                key: 'capacity',
                label: 'Total Daya Tampung',
                value: totalCapacity.toLocaleString('id-ID'),
                tag: 'Kuota',
                icon: Users,
                gradient: 'bg-gradient-to-br from-[#01a9ac] to-[#01dbdf]',
                solidIconBg: 'bg-[#01a9ac]/12 text-[#01a9ac]',
                solidTagColor: 'text-[#01a9ac]',
                solidHoverBorder: 'hover:border-[#01a9ac]/50',
                bars: [42, 68, 56, 88, 74],
            });
        } else {
            list.push({
                key: 'featured-programs',
                label: 'Program Unggulan',
                value: featuredPrograms.items.length,
                tag: 'Unggulan',
                icon: Award,
                gradient: 'bg-gradient-to-br from-[#01a9ac] to-[#01dbdf]',
                solidIconBg: 'bg-[#01a9ac]/12 text-[#01a9ac]',
                solidTagColor: 'text-[#01a9ac]',
                solidHoverBorder: 'hover:border-[#01a9ac]/50',
                bars: [42, 68, 56, 88, 74],
            });
        }

        list.push(
            {
                key: 'majors',
                label: 'Jurusan / Peminatan',
                value: majors.length,
                tag: 'Program',
                icon: BookOpen,
                gradient: 'bg-gradient-to-br from-[#0ac282] to-[#0df3a3]',
                solidIconBg: 'bg-[#0ac282]/12 text-[#0ac282]',
                solidTagColor: 'text-[#0ac282]',
                solidHoverBorder: 'hover:border-[#0ac282]/50',
                bars: [35, 62, 78, 54, 92],
            },
            {
                key: 'tracks',
                label: 'Jalur Pendaftaran',
                value: tracks.length,
                tag: 'Seleksi',
                icon: Compass,
                gradient: 'bg-gradient-to-br from-[#fe9365] to-[#feb798]',
                solidIconBg: 'bg-[#fe9365]/15 text-[#e66f3d]',
                solidTagColor: 'text-[#e66f3d]',
                solidHoverBorder: 'hover:border-[#fe9365]/50',
                bars: [50, 40, 72, 85, 66],
            },
            {
                key: 'waves',
                label: 'Gelombang Terjadwal',
                value: waves.length,
                tag: 'Agenda',
                icon: CalendarRange,
                gradient: 'bg-gradient-to-br from-[#fe5d70] to-[#fe909d]',
                solidIconBg: 'bg-[#fe5d70]/12 text-[#fe5d70]',
                solidTagColor: 'text-[#fe5d70]',
                solidHoverBorder: 'hover:border-[#fe5d70]/50',
                bars: [30, 58, 48, 82, 70],
            },
        );

        return list;
    }, [showQuotaCapacity, totalCapacity, featuredPrograms.items.length, majors.length, tracks.length, waves.length]);

    const effectiveQuotaView = showQuotaCapacity ? quotaView : 'cards';

    return (
        <div
            className="spmb-portal-scope min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]"
            style={typographyStyle}
        >
            <PortalCustomFontStyle typography={portalChrome.typography} />

            {/* Top Announcement Ribbon (Optional via Portal CMS) */}
            {portalContent.announcement_banner_enabled &&
                portalContent.announcement_banner_text &&
                !announcementDismissed && (
                    <div className={`bg-gradient-to-r ${announcementTone} px-4 py-2 text-white`}>
                        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 text-[12.5px] font-semibold 2xl:max-w-[1400px]">
                            <div className="flex flex-1 items-center justify-center gap-2 text-center">
                                <Megaphone className="h-4 w-4 shrink-0" />
                                <span>{portalContent.announcement_banner_text}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAnnouncementDismissed(true)}
                                aria-label="Tutup pengumuman"
                                className="shrink-0 cursor-pointer rounded-md p-1 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </div>
                )}

            {/* 2-Layer Glassmorphism Portal Navbar with Auto-Hide / Auto-Unhide (Zero Admin Shortcuts) */}
            <PortalNavbar
                schoolName={schoolDetail.school_name}
                schoolLevel={schoolDetail.school_level}
                activeYearName={activeYear?.name}
                navLinks={navLinks}
                topbarEnabled={portalChrome.topbar_enabled}
                topbarWhatsapp={portalChrome.topbar_whatsapp}
                topbarEmail={portalChrome.topbar_email}
                socialLinks={portalChrome.social_links}
                autoHide={portalChrome.navbar_autohide}
                announcementEnabled={isAnnouncementEnabled}
            />

            {/* Full-Width Modern Hero Slider */}
            <PortalHeroSlider
                slides={slides}
                autoplay={portalContent.slider_autoplay}
                intervalMs={portalContent.slider_interval_ms}
                showQuickCheckWidget={portalContent.show_quick_check_widget}
                isApplicant={isApplicant}
                openWave={openWave}
                schoolName={schoolDetail.school_name}
                activeYearName={activeYear?.name ?? null}
                announcementEnabled={isAnnouncementEnabled}
                selectionEnabled={selectionEnabled}
                heroAltCard={heroAltCard}
                helpdeskWhatsapp={portalChrome.helpdesk_whatsapp || footerWaPhone}
            />

            <main className="animate-page-enter relative z-20 mx-auto max-w-7xl space-y-12 px-4 pb-16 sm:space-y-14 sm:px-6 lg:px-8 2xl:max-w-[1400px] 2xl:space-y-16 2xl:px-10">
                {/* Floating Bento Stats Strip (Colorful Adminty Gradients OR Solid Minimalist) */}
                {portalContent.show_stats_strip && statsCards.length > 0 && (
                    <section aria-label="Statistik Singkat SPMB" className="relative z-20 -mt-9 sm:-mt-12">
                        <div
                            className={`grid gap-3.5 sm:gap-5 ${
                                statsCards.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'
                            }`}
                        >
                            {statsCards.map((card) => {
                                const Icon = card.icon;
                                if (isColorfulStats) {
                                    return (
                                        <div
                                            key={card.key}
                                            className={`group overflow-hidden rounded-2xl text-white transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${card.gradient}`}
                                            style={{ boxShadow: '0 8px 24px -6px rgba(15, 23, 42, 0.25)' }}
                                        >
                                            <div className="flex items-start justify-between gap-2 p-4 sm:p-5">
                                                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/22 text-white backdrop-blur-xs sm:h-11 sm:w-11">
                                                    <Icon className="h-5 w-5" />
                                                </span>
                                                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wider text-white uppercase">
                                                    {card.tag}
                                                </span>
                                            </div>
                                            <div className="flex items-end justify-between gap-2 px-4 pb-4 sm:px-5 sm:pb-5">
                                                <div className="min-w-0">
                                                    <div className="portal-stat-value font-extrabold text-white">
                                                        {card.value}
                                                    </div>
                                                    <div className="mt-1 truncate text-[12px] font-semibold text-white/95 sm:text-[13px]">
                                                        {card.label}
                                                    </div>
                                                </div>
                                                <div className="hidden sm:block">
                                                    <MiniSparkline bars={card.bars} />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <div
                                        key={card.key}
                                        className={`group rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-4 transition-all duration-300 hover:-translate-y-1 sm:p-5 ${card.solidHoverBorder}`}
                                        style={{ boxShadow: 'var(--shadow-card)' }}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                className={`flex h-10 w-10 items-center justify-center rounded-xl sm:h-11 sm:w-11 ${card.solidIconBg}`}
                                            >
                                                <Icon className="h-5 w-5" />
                                            </span>
                                            <span
                                                className={`text-[11px] font-bold tracking-wider uppercase ${card.solidTagColor}`}
                                            >
                                                {card.tag}
                                            </span>
                                        </div>
                                        <div className="portal-stat-value mt-3 font-extrabold text-[var(--text-heading)]">
                                            {card.value}
                                        </div>
                                        <div className="mt-1 text-[12.5px] font-medium text-[var(--text-muted)]">
                                            {card.label}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* Banner Informasi & Promosi Dinamis */}
                {portalContent.show_banners_section && banners.length > 0 && (
                    <div className={portalContent.show_stats_strip ? '' : 'pt-10'}>
                        <PortalPromoBanners
                            title={portalContent.banners_section_title || 'Informasi & Sorotan SPMB'}
                            banners={banners}
                            isApplicant={isApplicant}
                            announcementEnabled={isAnnouncementEnabled}
                        />
                    </div>
                )}

                {/* Dual Spotlight: Alur Pendaftaran & Periode Pendaftaran */}
                <PortalSpotlightSection data={spotlightInfo} />

                {/* Program Unggulan */}
                <PortalFeaturedPrograms data={featuredPrograms} />

                {/* Modern Colorful Execution Timeline */}
                {portalContent.show_timeline_section && timelineItems.length > 0 && (
                    <PortalTimeline
                        title={portalContent.timeline_section_title || 'Linimasa Pelaksanaan SPMB'}
                        items={timelineItems}
                        announcementEnabled={isAnnouncementEnabled}
                    />
                )}

                {/* Keunggulan Sekolah */}
                {portalContent.show_highlights_section && highlights.length > 0 && (
                    <section id="keunggulan" className="scroll-mt-28 space-y-6">
                        <div className="max-w-2xl">
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Keunggulan Layanan</span>
                            </span>
                            <h2 className="portal-heading-lg mt-1 mb-0 font-extrabold tracking-tight text-[var(--text-heading)]">
                                Mengapa Mendaftar di {schoolDetail.school_name}?
                            </h2>
                        </div>

                        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                            {highlights.map((item, idx) => {
                                const tone = HIGHLIGHT_COLORS[idx % HIGHLIGHT_COLORS.length];
                                return (
                                    <div
                                        key={`${item.title}-${idx}`}
                                        className={`rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg ${tone.ring}`}
                                        style={{ boxShadow: 'var(--shadow-card)' }}
                                    >
                                        <span
                                            className={`mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl ${tone.bg}`}
                                        >
                                            {renderHighlightIcon(item.icon)}
                                        </span>
                                        <h3 className="mt-0 mb-2 text-[16px] font-bold text-[var(--text-heading)]">
                                            {item.title}
                                        </h3>
                                        <p className="m-0 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                                            {item.description}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* Alur Pendaftaran — Connected Journey */}
                {portalContent.show_flow_section && flowSteps.length > 0 && (
                    <section id="alur" className="scroll-mt-28 space-y-6">
                        <div className="text-center">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#01a9ac]/12 px-3.5 py-1 text-[11.5px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                <span>Tahapan Mudah</span>
                            </span>
                            <h2 className="portal-heading-lg mt-2.5 mb-1 font-extrabold tracking-tight text-[var(--text-heading)]">
                                Alur Pendaftaran Murid Baru
                            </h2>
                            <p className="mx-auto mt-0 mb-0 max-w-xl text-[13.5px] text-[var(--text-muted)]">
                                Ikuti langkah singkat berikut untuk menyelesaikan pendaftaran hingga tahap daftar ulang.
                            </p>
                        </div>

                        <div className="relative">
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute top-11 right-16 left-16 hidden h-[2px] bg-gradient-to-r from-[#01a9ac]/20 via-[#0ac282]/50 to-[#01a9ac]/20 lg:block"
                            />
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                {flowSteps.map((step, idx) => (
                                    <div
                                        key={`${step.title}-${idx}`}
                                        className="relative flex flex-col rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-5 transition-all duration-300 hover:-translate-y-1 hover:border-[#01a9ac]/50 hover:shadow-lg"
                                        style={{ boxShadow: 'var(--shadow-card)' }}
                                    >
                                        <div className="mb-4 flex items-center justify-between">
                                            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#01a9ac] to-[#0ac282] text-[15px] font-extrabold text-white shadow-md shadow-[#01a9ac]/20">
                                                {String(idx + 1).padStart(2, '0')}
                                            </span>
                                            <span className="text-[11px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
                                                Tahap {idx + 1}
                                            </span>
                                        </div>
                                        <h3 className="mt-0 mb-2 text-[15px] font-bold text-[var(--text-heading)]">
                                            {step.title}
                                        </h3>
                                        <p className="m-0 text-[13px] leading-relaxed text-[var(--text-muted)]">
                                            {step.description}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </section>
                )}

                {/* Jadwal Gelombang SPMB */}
                {portalContent.show_waves_section && waves.length > 0 && (
                    <section id="jadwal" className="scroll-mt-28 space-y-6">
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <div>
                                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                    <CalendarRange className="h-3.5 w-3.5" />
                                    <span>Agenda SPMB</span>
                                </span>
                                <h2 className="portal-heading-lg mt-1 mb-0 font-extrabold tracking-tight text-[var(--text-heading)]">
                                    Jadwal Gelombang SPMB {activeYear ? `TA ${activeYear.name}` : ''}
                                </h2>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            {waves.map((wave) => {
                                const isOpen = wave.status === 'open';
                                return (
                                    <div
                                        key={wave.id}
                                        className={`relative overflow-hidden rounded-2xl border bg-[var(--surface-card)] p-6 transition-all duration-300 hover:shadow-lg ${
                                            isOpen
                                                ? 'border-[#0ac282] ring-1 ring-[#0ac282]/30'
                                                : 'border-[var(--border-default)]'
                                        }`}
                                        style={{ boxShadow: 'var(--shadow-card)' }}
                                    >
                                        <div
                                            className={`absolute top-0 right-0 left-0 h-1 ${
                                                isOpen
                                                    ? 'bg-gradient-to-r from-[#0ac282] to-[#01a9ac]'
                                                    : 'bg-[var(--border-default)]'
                                            }`}
                                        />

                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <div className="text-[11px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
                                                    {wave.code}
                                                </div>
                                                <h3 className="mt-0.5 mb-0 text-[17px] font-extrabold text-[var(--text-heading)]">
                                                    {wave.name}
                                                </h3>
                                            </div>
                                            <span
                                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold text-white ${
                                                    isOpen
                                                        ? 'bg-[#0ac282]'
                                                        : wave.status === 'announced'
                                                          ? 'bg-[#01a9ac]'
                                                          : 'bg-[#64748b]'
                                                }`}
                                            >
                                                {isOpen && (
                                                    <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                                                )}
                                                <span>
                                                    {isOpen
                                                        ? 'Sedang Dibuka'
                                                        : wave.status === 'announced'
                                                          ? 'Diumumkan'
                                                          : wave.status === 'closed'
                                                            ? 'Ditutup'
                                                            : 'Segera Dibuka'}
                                                </span>
                                            </span>
                                        </div>

                                        <dl className="mt-5 mb-0 grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-2">
                                            <div className="rounded-xl border border-[var(--border-default)]/70 bg-[var(--surface-canvas)] p-3.5">
                                                <dt className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                                    Masa Pendaftaran
                                                </dt>
                                                <dd className="mt-1 mb-0 font-bold text-[var(--text-heading)]">
                                                    {formatDateRange(
                                                        wave.registration_start_date,
                                                        wave.registration_end_date,
                                                        true,
                                                    )}
                                                </dd>
                                            </div>

                                            {isAnnouncementEnabled && wave.announcement_date && (
                                                <div className="rounded-xl border border-[var(--border-default)]/70 bg-[var(--surface-canvas)] p-3.5">
                                                    <dt className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                                        Pengumuman Hasil
                                                    </dt>
                                                    <dd className="mt-1 mb-0 font-bold text-[var(--text-heading)]">
                                                        {formatDateLong(wave.announcement_date)}
                                                    </dd>
                                                </div>
                                            )}

                                            {reregistrationEnabled &&
                                                (wave.reregistration_start_date || wave.reregistration_end_date) && (
                                                    <div className="rounded-xl border border-[var(--border-default)]/70 bg-[var(--surface-canvas)] p-3.5">
                                                        <dt className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                                            Daftar Ulang
                                                        </dt>
                                                        <dd className="mt-1 mb-0 font-bold text-[var(--text-heading)]">
                                                            {formatDateRange(
                                                                wave.reregistration_start_date,
                                                                wave.reregistration_end_date,
                                                                true,
                                                            )}
                                                        </dd>
                                                    </div>
                                                )}

                                            <div className="rounded-xl border border-[var(--border-default)]/70 bg-[var(--surface-canvas)] p-3.5">
                                                <dt className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                                    Biaya Pendaftaran
                                                </dt>
                                                <dd className="mt-1 mb-0 font-extrabold text-[#0ac282]">
                                                    {wave.is_paid_registration
                                                        ? `Rp ${Number(wave.registration_fee).toLocaleString('id-ID')}`
                                                        : 'Gratis'}
                                                </dd>
                                            </div>
                                        </dl>

                                        {(() => {
                                            const waveTracks = tracks.filter(
                                                (t) =>
                                                    !t.wave_ids ||
                                                    t.wave_ids.length === 0 ||
                                                    t.wave_ids.includes(wave.id),
                                            );
                                            if (waveTracks.length === 0) return null;
                                            return (
                                                <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-default)]/70 pt-3 text-[11.5px]">
                                                    <span className="font-semibold text-[var(--text-muted)]">
                                                        Jalur tersedia:
                                                    </span>
                                                    {waveTracks.map((t) => (
                                                        <span
                                                            key={t.id}
                                                            className="rounded-md border border-[#01a9ac]/25 bg-[#01a9ac]/10 px-2 py-0.5 font-semibold text-[#01a9ac]"
                                                        >
                                                            {t.name}
                                                        </span>
                                                    ))}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* Jurusan / Peminatan (Optional Daya Tampung Visibility) */}
                {portalContent.show_quotas_section && majors.length > 0 && (
                    <section id="jurusan" className="scroll-mt-28 space-y-6">
                        <div className="flex flex-wrap items-end justify-between gap-4">
                            <div>
                                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#0ac282] uppercase">
                                    <BookOpen className="h-3.5 w-3.5" />
                                    <span>Program Keahlian & Peminatan</span>
                                </span>
                                <h2 className="portal-heading-lg mt-1 mb-0 font-extrabold tracking-tight text-[var(--text-heading)]">
                                    {showQuotaCapacity ? 'Jurusan & Daya Tampung' : 'Pilihan Jurusan / Peminatan'}
                                </h2>
                                <p className="mt-1 mb-0 text-[13px] text-[var(--text-muted)]">
                                    {showQuotaCapacity
                                        ? `Distribusi kursi penerimaan pada ${openWave?.name ?? 'gelombang aktif'}`
                                        : `Program jurusan yang dibuka di ${schoolDetail.school_name}`}
                                </p>
                            </div>

                            {showQuotaCapacity && (
                                <div className="inline-flex rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] p-1">
                                    <button
                                        type="button"
                                        onClick={() => setQuotaView('cards')}
                                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12.5px] font-bold transition-all ${
                                            effectiveQuotaView === 'cards'
                                                ? 'bg-[#01a9ac] text-white shadow-xs'
                                                : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                                        }`}
                                    >
                                        <LayoutGrid className="h-3.5 w-3.5" />
                                        <span>Kartu Jurusan</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setQuotaView('table')}
                                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12.5px] font-bold transition-all ${
                                            effectiveQuotaView === 'table'
                                                ? 'bg-[#01a9ac] text-white shadow-xs'
                                                : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                                        }`}
                                    >
                                        <Table2 className="h-3.5 w-3.5" />
                                        <span>Matriks Kuota</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        {effectiveQuotaView === 'cards' ? (
                            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                                {majors.map((major, idx) => {
                                    const accent = MAJOR_ACCENTS[idx % MAJOR_ACCENTS.length];
                                    const sharePct =
                                        totalCapacity > 0
                                            ? Math.min(100, Math.round((major.total_quota / totalCapacity) * 100))
                                            : 0;
                                    return (
                                        <div
                                            key={major.id}
                                            className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] transition-all duration-300 hover:-translate-y-1 hover:border-[#01a9ac]/50 hover:shadow-lg"
                                            style={{ boxShadow: 'var(--shadow-card)' }}
                                        >
                                            <div className={`h-2 w-full bg-gradient-to-r ${accent}`} />
                                            <div className="flex flex-1 flex-col p-5">
                                                <div className="flex items-start justify-between gap-2">
                                                    <span
                                                        className={`rounded-lg bg-gradient-to-r ${accent} px-2.5 py-1 text-[11px] font-extrabold text-white`}
                                                    >
                                                        {major.code}
                                                    </span>
                                                    {showQuotaCapacity ? (
                                                        <span className="rounded-full bg-[#01a9ac]/12 px-3 py-1 text-[12px] font-extrabold text-[#01a9ac]">
                                                            {major.total_quota} Kursi
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#0ac282]/12 px-2.5 py-1 text-[11px] font-bold text-[#0ac282]">
                                                            <GraduationCap className="h-3.5 w-3.5" />
                                                            <span>Tersedia</span>
                                                        </span>
                                                    )}
                                                </div>

                                                <h3 className="mt-3 mb-1.5 text-[16px] font-bold text-[var(--text-heading)]">
                                                    {major.name}
                                                </h3>
                                                {major.description ? (
                                                    <p className="mt-0 mb-4 text-[13px] leading-relaxed text-[var(--text-muted)]">
                                                        {major.description}
                                                    </p>
                                                ) : (
                                                    <p className="mt-0 mb-4 text-[13px] leading-relaxed text-[var(--text-muted)]">
                                                        Program peminatan unggulan dengan kurikulum terarah dan
                                                        pendampingan belajar optimal.
                                                    </p>
                                                )}

                                                {showQuotaCapacity && (
                                                    <div className="mt-auto space-y-3 pt-2">
                                                        <div>
                                                            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                                                                <span>Proporsi Daya Tampung</span>
                                                                <span>{sharePct}%</span>
                                                            </div>
                                                            <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-canvas)]">
                                                                <div
                                                                    className={`h-full rounded-full bg-gradient-to-r ${accent}`}
                                                                    style={{ width: `${Math.max(8, sharePct)}%` }}
                                                                />
                                                            </div>
                                                        </div>

                                                        {tracks.length > 0 && (
                                                            <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-default)]/70 pt-3">
                                                                {tracks.map((track) => (
                                                                    <span
                                                                        key={track.id}
                                                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-canvas)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-primary)]"
                                                                    >
                                                                        <span className="text-[var(--text-muted)]">
                                                                            {track.name}:
                                                                        </span>
                                                                        <strong className="text-[#01a9ac]">
                                                                            {quotaLookup.get(
                                                                                `${track.id}:${major.id}`,
                                                                            ) ?? 0}
                                                                        </strong>
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {!showQuotaCapacity && (
                                                    <div className="mt-auto border-t border-[var(--border-default)]/70 pt-3">
                                                        <Link
                                                            href={isApplicant ? '/portal' : '/daftar'}
                                                            className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#01a9ac] transition-colors hover:text-[#0ac282]"
                                                        >
                                                            <span>Pilih Jurusan Ini</span>
                                                            <ArrowRight className="h-3.5 w-3.5" />
                                                        </Link>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div
                                className="overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)]"
                                style={{ boxShadow: 'var(--shadow-card)' }}
                            >
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-[13.5px]">
                                        <thead>
                                            <tr className="border-b border-[var(--border-table)] bg-[var(--surface-canvas)] text-[var(--text-heading)]">
                                                <th className="py-3.5 pr-3 pl-6 font-bold">Jurusan / Peminatan</th>
                                                {tracks.map((t) => (
                                                    <th key={t.id} className="px-3 py-3.5 text-center font-bold">
                                                        {t.name}
                                                    </th>
                                                ))}
                                                <th className="py-3.5 pr-6 pl-3 text-right font-bold">Total Kursi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[var(--border-default)]">
                                            {majors.map((major) => (
                                                <tr
                                                    key={major.id}
                                                    className="transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.025]"
                                                >
                                                    <td className="py-3.5 pr-3 pl-6">
                                                        <span className="mr-2 inline-block rounded-md bg-[#404E67] px-2 py-0.5 text-[11px] font-bold text-white">
                                                            {major.code}
                                                        </span>
                                                        <span className="font-semibold text-[var(--text-heading)]">
                                                            {major.name}
                                                        </span>
                                                    </td>
                                                    {tracks.map((track) => (
                                                        <td
                                                            key={track.id}
                                                            className="px-3 py-3.5 text-center font-semibold"
                                                        >
                                                            {quotaLookup.get(`${track.id}:${major.id}`) ?? 0}
                                                        </td>
                                                    ))}
                                                    <td className="py-3.5 pr-6 pl-3 text-right font-extrabold text-[#01a9ac]">
                                                        {major.total_quota} kursi
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </section>
                )}

                {/* Panduan Jalur & Syarat Berkas (Bobot Seleksi opsional sesuai modul) */}
                {portalContent.show_tracks_section &&
                    selectedTrack &&
                    (() => {
                        const showTrackScoring = selectionEnabled && selectedTrack.scoring_components.length > 0;
                        return (
                            <section id="jalur" className="scroll-mt-28 space-y-6">
                                <div>
                                    <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                        <FileCheck2 className="h-3.5 w-3.5" />
                                        <span>
                                            {selectionEnabled ? 'Persyaratan & Penilaian' : 'Persyaratan Pendaftaran'}
                                        </span>
                                    </span>
                                    <h2 className="portal-heading-lg mt-1 mb-0 font-extrabold tracking-tight text-[var(--text-heading)]">
                                        {selectionEnabled
                                            ? 'Panduan Jalur, Syarat Berkas & Bobot Seleksi'
                                            : 'Panduan Jalur & Syarat Berkas'}
                                    </h2>
                                </div>

                                <div
                                    className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-5 sm:p-7"
                                    style={{ boxShadow: 'var(--shadow-card)' }}
                                >
                                    <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
                                        {tracks.map((track) => {
                                            const active = track.id === selectedTrack.id;
                                            return (
                                                <button
                                                    key={track.id}
                                                    type="button"
                                                    onClick={() => setActiveTrackId(track.id)}
                                                    className={`shrink-0 cursor-pointer rounded-xl px-4 py-2.5 text-[13px] font-bold transition-all ${
                                                        active
                                                            ? 'bg-gradient-to-r from-[#01a9ac] to-[#0ac282] text-white shadow-sm'
                                                            : 'border border-[var(--border-default)] bg-[var(--surface-canvas)] text-[var(--text-muted)] hover:border-[#01a9ac]/60 hover:text-[var(--text-heading)]'
                                                    }`}
                                                >
                                                    {track.name}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {selectedTrack.description && (
                                        <div className="mb-6 rounded-xl border border-[#01a9ac]/25 bg-[#01a9ac]/6 px-4 py-3 text-[13.5px] text-[var(--text-primary)]">
                                            {selectedTrack.description}
                                            {majorSelectionEnabled && (
                                                <>
                                                    {' '}
                                                    <span className="font-bold text-[#01a9ac]">
                                                        (Maksimal {selectedTrack.max_major_choices} pilihan jurusan)
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                    )}

                                    <div
                                        className={`grid grid-cols-1 gap-6 ${showTrackScoring ? 'lg:grid-cols-2' : ''}`}
                                    >
                                        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-canvas)] p-5">
                                            <div className="mb-4 flex items-center gap-2.5">
                                                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#01a9ac]/15 text-[#01a9ac]">
                                                    <FileCheck2 className="h-4 w-4" />
                                                </span>
                                                <div>
                                                    <h3 className="m-0 text-[15px] font-bold text-[var(--text-heading)]">
                                                        Persyaratan Berkas Unggahan
                                                    </h3>
                                                    <p className="m-0 text-[11.5px] text-[var(--text-muted)]">
                                                        Siapkan berkas dalam format digital yang jelas terbaca
                                                    </p>
                                                </div>
                                            </div>
                                            {selectedTrack.documents.length === 0 ? (
                                                <p className="m-0 rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-4 text-[13px] text-[var(--text-muted)]">
                                                    Belum ada berkas khusus yang diwajibkan pada jalur ini.
                                                </p>
                                            ) : (
                                                <ul className="m-0 list-none space-y-2.5 p-0 text-[13px]">
                                                    {selectedTrack.documents.map((doc) => (
                                                        <li
                                                            key={doc.id}
                                                            className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-default)]/70 bg-[var(--surface-card)] p-3.5"
                                                        >
                                                            <div className="min-w-0">
                                                                <div className="font-bold text-[var(--text-heading)]">
                                                                    {doc.label}
                                                                </div>
                                                                <div className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                                                                    Format: {doc.allowed_mimes} · Maks{' '}
                                                                    {(doc.max_size_kb / 1024).toFixed(1)} MB
                                                                </div>
                                                            </div>
                                                            <span
                                                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold text-white ${
                                                                    doc.is_required ? 'bg-[#fe5d70]' : 'bg-[#64748b]'
                                                                }`}
                                                            >
                                                                {doc.is_required ? 'Wajib' : 'Opsional'}
                                                            </span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>

                                        {showTrackScoring && (
                                            <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-canvas)] p-5">
                                                <div className="mb-4 flex items-center gap-2.5">
                                                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fe9365]/18 text-[#e66f3d]">
                                                        <Award className="h-4 w-4" />
                                                    </span>
                                                    <div>
                                                        <h3 className="m-0 text-[15px] font-bold text-[var(--text-heading)]">
                                                            Komponen Penilaian & Bobot Seleksi
                                                        </h3>
                                                        <p className="m-0 text-[11.5px] text-[var(--text-muted)]">
                                                            Perhitungan pemeringkatan dilakukan objektif sesuai bobot
                                                            berikut
                                                        </p>
                                                    </div>
                                                </div>
                                                <ul className="m-0 list-none space-y-3 p-0 text-[13px]">
                                                    {selectedTrack.scoring_components.map((comp) => {
                                                        const pct = Math.min(
                                                            100,
                                                            Math.max(0, Number(comp.weight_percent) || 0),
                                                        );
                                                        return (
                                                            <li
                                                                key={comp.id}
                                                                className="rounded-xl border border-[var(--border-default)]/70 bg-[var(--surface-card)] p-3.5"
                                                            >
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <div className="font-bold text-[var(--text-heading)]">
                                                                        {comp.label}
                                                                    </div>
                                                                    <span className="rounded-full bg-[#01a9ac]/15 px-2.5 py-0.5 text-[12px] font-extrabold text-[#01a9ac]">
                                                                        {comp.weight_percent}%
                                                                    </span>
                                                                </div>
                                                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-canvas)]">
                                                                    <div
                                                                        className="h-full rounded-full bg-gradient-to-r from-[#01a9ac] to-[#0ac282]"
                                                                        style={{ width: `${Math.max(6, pct)}%` }}
                                                                    />
                                                                </div>
                                                                <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                                                                    Prioritas penentu peringkat #
                                                                    {comp.tie_breaker_priority}
                                                                </div>
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </section>
                        );
                    })()}

                {/* Split FAQ & Service Desk Card */}
                {portalContent.show_faq_section && faqItems.length > 0 && (
                    <section id="faq" className="scroll-mt-28">
                        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                            <div className="space-y-4 lg:sticky lg:top-28 lg:col-span-4 lg:self-start">
                                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                    <HelpCircle className="h-3.5 w-3.5" />
                                    <span>Pusat Bantuan</span>
                                </span>
                                <h2 className="portal-heading-lg mt-1 mb-0 font-extrabold tracking-tight text-[var(--text-heading)]">
                                    Pertanyaan yang Sering Diajukan
                                </h2>
                                <p className="mt-0 mb-0 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                                    {isAnnouncementEnabled && selectionEnabled
                                        ? 'Temukan jawaban singkat seputar persyaratan, biaya pendaftaran, hingga pengumuman hasil seleksi.'
                                        : 'Temukan jawaban singkat seputar persyaratan berkas, biaya, dan alur pendaftaran murid baru.'}
                                </p>

                                {(portalContent.contact_hours || footerWaPhone) && (
                                    <div
                                        className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-5"
                                        style={{ boxShadow: 'var(--shadow-card)' }}
                                    >
                                        <div className="text-[13.5px] font-bold text-[var(--text-heading)]">
                                            Loket Layanan Panitia SPMB
                                        </div>
                                        {portalContent.contact_hours && (
                                            <div className="flex items-start gap-2.5 text-[13px] text-[var(--text-muted)]">
                                                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                                                <span>{portalContent.contact_hours}</span>
                                            </div>
                                        )}
                                        {footerWaPhone && (
                                            <div className="flex items-start gap-2.5 text-[13px] text-[var(--text-muted)]">
                                                <WhatsAppIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#25D366]" />
                                                {footerWaHref ? (
                                                    <a
                                                        href={footerWaHref}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="font-semibold text-[var(--text-heading)] hover:text-[#128C7E]"
                                                    >
                                                        {footerWaPhone}
                                                    </a>
                                                ) : (
                                                    <span className="font-semibold text-[var(--text-heading)]">
                                                        {footerWaPhone}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-3 lg:col-span-8">
                                {faqItems.map((faq, idx) => {
                                    const isOpen = openFaqIdx === idx;
                                    return (
                                        <div
                                            key={`${faq.question}-${idx}`}
                                            className={`overflow-hidden rounded-2xl border bg-[var(--surface-card)] transition-colors ${
                                                isOpen ? 'border-[#01a9ac]/60' : 'border-[var(--border-default)]'
                                            }`}
                                            style={{ boxShadow: 'var(--shadow-card)' }}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                                                className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-[14px] font-bold text-[var(--text-heading)] transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.025]"
                                            >
                                                <span>{faq.question}</span>
                                                <span
                                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                                                        isOpen
                                                            ? 'bg-[#01a9ac] text-white'
                                                            : 'bg-[var(--surface-canvas)] text-[#01a9ac]'
                                                    }`}
                                                >
                                                    <ChevronDown
                                                        className={`h-4 w-4 transition-transform duration-300 ${
                                                            isOpen ? 'rotate-180' : ''
                                                        }`}
                                                    />
                                                </span>
                                            </button>
                                            <div
                                                className="spmb-collapse-grid"
                                                data-collapsed={isOpen ? 'false' : 'true'}
                                            >
                                                <div className="spmb-collapse-inner">
                                                    <div className="border-t border-[var(--border-default)]/70 bg-[var(--surface-canvas)]/70 px-5 py-4 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                                                        {faq.answer}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                )}

                {/* Closing Call-to-Action Banner */}
                <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#16253b] via-[#135663] to-[#01a9ac] px-6 py-10 text-white shadow-xl sm:px-12 sm:py-12">
                    <div className="spmb-hero-grid-pattern pointer-events-none absolute inset-0 opacity-50" />
                    <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
                        <div className="max-w-2xl">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-[11.5px] font-bold tracking-wide uppercase backdrop-blur-sm">
                                <GraduationCap className="h-3.5 w-3.5 text-[#0df3a3]" />
                                <span>{activeYear ? `Tahun Ajaran ${activeYear.name}` : 'SPMB'}</span>
                            </span>
                            <h2 className="portal-heading-lg mt-3 mb-2 font-extrabold">
                                Siap Bergabung Bersama {schoolDetail.school_name}?
                            </h2>
                            <p className="m-0 text-[14px] leading-relaxed text-white/85">
                                Buat akun calon murid sekarang untuk mengisi formulir pendaftaran, mengunggah berkas,
                                dan memantau {selectionEnabled ? 'status seleksi' : 'perkembangan pendaftaran'} secara
                                langsung.
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-3">
                            {isApplicant ? (
                                <Link
                                    href="/portal"
                                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-white px-6 py-3 text-[13.5px] font-extrabold text-[#16253b] shadow-md transition-all hover:-translate-y-0.5 hover:bg-[#0df3a3]"
                                >
                                    <UserCheck className="h-4 w-4" />
                                    <span>Buka Portal Pendaftar</span>
                                </Link>
                            ) : (
                                <Link
                                    href="/daftar"
                                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-white px-6 py-3 text-[13.5px] font-extrabold text-[#16253b] shadow-md transition-all hover:-translate-y-0.5 hover:bg-[#0df3a3]"
                                >
                                    <UserPlus className="h-4 w-4" />
                                    <span>Daftar Sekarang</span>
                                    <ArrowRight className="h-4 w-4" />
                                </Link>
                            )}
                            {isAnnouncementEnabled ? (
                                <Link
                                    href="/cek-status"
                                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-5 py-3 text-[13.5px] font-bold text-white backdrop-blur-sm transition-all hover:bg-white/20"
                                >
                                    <Search className="h-4 w-4" />
                                    <span>{selectionEnabled ? 'Cek Pengumuman' : 'Cek Status'}</span>
                                </Link>
                            ) : majorSelectionEnabled && majors.length > 0 ? (
                                <a
                                    href="#jurusan"
                                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-5 py-3 text-[13.5px] font-bold text-white backdrop-blur-sm transition-all hover:bg-white/20"
                                >
                                    <BookOpen className="h-4 w-4" />
                                    <span>Lihat Program Jurusan</span>
                                </a>
                            ) : (
                                <a
                                    href="#jadwal"
                                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-5 py-3 text-[13.5px] font-bold text-white backdrop-blur-sm transition-all hover:bg-white/20"
                                >
                                    <CalendarRange className="h-4 w-4" />
                                    <span>Lihat Jadwal</span>
                                </a>
                            )}
                        </div>
                    </div>
                </section>

                {portalMap?.visible && (
                    <PortalLocationSection
                        mapData={portalMap}
                        schoolName={schoolDetail.school_name}
                        npsn={schoolDetail.npsn}
                        phone={portalChrome.topbar_whatsapp || schoolDetail.phone}
                        contactHours={portalChrome.contact_hours}
                    />
                )}
            </main>

            {/* Modern Multi-Column Public Footer (Zero Admin Links, Zero Changelog) */}
            <footer
                id="kontak"
                className="border-t border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-primary)]"
            >
                <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 2xl:max-w-[1400px] 2xl:px-10">
                    <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
                        <div className="space-y-3 md:col-span-5">
                            <div className="flex items-center gap-3">
                                {school.school_logo_url ? (
                                    <img
                                        src={school.school_logo_url}
                                        alt={schoolDetail.school_name}
                                        className="h-11 w-11 rounded-xl border border-[var(--border-default)] bg-white object-contain p-1"
                                    />
                                ) : (
                                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#01a9ac] to-[#0ac282] text-white">
                                        <GraduationCap className="h-5 w-5" />
                                    </span>
                                )}
                                <div>
                                    <div className="text-[15.5px] font-extrabold text-[var(--text-heading)]">
                                        {schoolDetail.school_name}
                                    </div>
                                    <div className="text-[12px] text-[var(--text-muted)]">
                                        {school.app_name || `Portal SPMB ${schoolDetail.school_level}`}
                                        {schoolDetail.npsn ? ` · NPSN ${schoolDetail.npsn}` : ''}
                                    </div>
                                </div>
                            </div>
                            {schoolDetail.address && (
                                <p className="m-0 flex items-start gap-2 text-[13px] leading-relaxed text-[var(--text-muted)]">
                                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                                    <span>{schoolDetail.address}</span>
                                </p>
                            )}
                            {portalChrome.social_links.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    {portalChrome.social_links.map((soc, idx) => (
                                        <a
                                            key={`${soc.platform}-footer-${idx}`}
                                            href={soc.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            aria-label={soc.label || soc.platform}
                                            title={soc.label || soc.platform}
                                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--surface-canvas)] text-[var(--text-primary)] transition-all hover:border-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                        >
                                            <SocialPlatformIcon platform={soc.platform} className="h-4 w-4" />
                                        </a>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="space-y-3 md:col-span-3">
                            <h3 className="m-0 text-[13px] font-extrabold tracking-wider text-[var(--text-heading)] uppercase">
                                Tautan Pendaftar
                            </h3>
                            <ul className="m-0 list-none space-y-2 p-0 text-[13px]">
                                <li>
                                    <a
                                        href="#beranda"
                                        className="text-[var(--text-muted)] transition-colors hover:text-[#01a9ac]"
                                    >
                                        Beranda Portal
                                    </a>
                                </li>
                                <li>
                                    <Link
                                        href={isApplicant ? '/portal' : '/daftar'}
                                        className="text-[var(--text-muted)] transition-colors hover:text-[#01a9ac]"
                                    >
                                        {isApplicant ? 'Portal Calon Murid' : 'Pendaftaran Akun Baru'}
                                    </Link>
                                </li>
                                {!isApplicant && (
                                    <li>
                                        <Link
                                            href="/login"
                                            className="text-[var(--text-muted)] transition-colors hover:text-[#01a9ac]"
                                        >
                                            Masuk Akun Pendaftar
                                        </Link>
                                    </li>
                                )}
                                {portalMap?.visible && (
                                    <li>
                                        <a
                                            href="#lokasi"
                                            className="text-[var(--text-muted)] transition-colors hover:text-[#01a9ac]"
                                        >
                                            Lokasi &amp; Peta Sekolah
                                        </a>
                                    </li>
                                )}
                                {allowBlankFormDownload && (
                                    <li>
                                        <a
                                            href="/formulir-kosong.pdf?download=1"
                                            className="text-[var(--text-muted)] transition-colors hover:text-[#01a9ac]"
                                        >
                                            Unduh Formulir Kosongan (PDF)
                                        </a>
                                    </li>
                                )}
                                {isAnnouncementEnabled ? (
                                    <li>
                                        <Link
                                            href="/cek-status"
                                            className="text-[var(--text-muted)] transition-colors hover:text-[#01a9ac]"
                                        >
                                            {selectionEnabled ? 'Cek Status & Pengumuman' : 'Cek Status Pendaftaran'}
                                        </Link>
                                    </li>
                                ) : (
                                    <>
                                        <li>
                                            <a
                                                href="#jadwal"
                                                className="text-[var(--text-muted)] transition-colors hover:text-[#01a9ac]"
                                            >
                                                Jadwal Pendaftaran
                                            </a>
                                        </li>
                                        <li>
                                            <a
                                                href="#jurusan"
                                                className="text-[var(--text-muted)] transition-colors hover:text-[#01a9ac]"
                                            >
                                                Program Jurusan & Peminatan
                                            </a>
                                        </li>
                                    </>
                                )}
                            </ul>
                        </div>

                        <div className="space-y-3 md:col-span-4">
                            <h3 className="m-0 text-[13px] font-extrabold tracking-wider text-[var(--text-heading)] uppercase">
                                Layanan & Kontak Panitia
                            </h3>
                            <div className="space-y-2 text-[13px] text-[var(--text-muted)]">
                                {portalContent.contact_hours && (
                                    <div className="flex items-start gap-2">
                                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                                        <span>{portalContent.contact_hours}</span>
                                    </div>
                                )}
                                {footerWaPhone && (
                                    <div className="flex items-start gap-2">
                                        <WhatsAppIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#25D366]" />
                                        {footerWaHref ? (
                                            <a
                                                href={footerWaHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="hover:text-[#128C7E]"
                                            >
                                                {footerWaPhone}
                                            </a>
                                        ) : (
                                            <span>{footerWaPhone}</span>
                                        )}
                                    </div>
                                )}
                                {(portalChrome.topbar_email || schoolDetail.email) && (
                                    <div className="flex items-start gap-2">
                                        <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#fe9365]" />
                                        <a
                                            href={`mailto:${portalChrome.topbar_email || schoolDetail.email}`}
                                            className="hover:text-[#01a9ac]"
                                        >
                                            {portalChrome.topbar_email || schoolDetail.email}
                                        </a>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-6 text-[12px] text-[var(--text-muted)]">
                        <div>{portalContent.footer_note || `Portal SPMB ${schoolDetail.school_name}`}</div>
                        <div>
                            {schoolDetail.school_name}
                            {activeYear ? ` · Tahun Ajaran ${activeYear.name}` : ''}
                        </div>
                    </div>
                </div>
            </footer>

            {/* Floating WhatsApp Helpdesk Widget */}
            <PortalHelpdeskWidget
                enabled={portalChrome.helpdesk_enabled}
                title={portalChrome.helpdesk_title}
                subtitle={portalChrome.helpdesk_subtitle}
                whatsapp={portalChrome.helpdesk_whatsapp}
                prefillMessage={portalChrome.helpdesk_prefill_message}
                contactHours={portalChrome.contact_hours}
                schoolName={schoolDetail.school_name}
                announcementEnabled={isAnnouncementEnabled}
                selectionEnabled={selectionEnabled}
            />
        </div>
    );
}
