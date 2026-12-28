import { Link, router } from '@inertiajs/react';
import {
    ArrowRight,
    CalendarRange,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Info,
    Pause,
    Play,
    Search,
    Sparkles,
    UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode, TouchEvent } from 'react';
import { useDateFormat } from '../../lib/datetime';
import type { PortalHeroAltCardData, PortalSlideItem } from '../../types/spmb';
import { WhatsAppIcon, buildWhatsAppUrl } from '../ui/BrandIcons';

interface ActiveWaveBrief {
    id: number;
    name: string;
    registration_start_date: string;
    registration_end_date: string;
    announcement_date: string | null;
    is_paid_registration: boolean;
    registration_fee: string;
    status: string;
}

interface PortalHeroSliderProps {
    slides: PortalSlideItem[];
    autoplay: boolean;
    intervalMs: number;
    showQuickCheckWidget: boolean;
    isApplicant: boolean;
    openWave: ActiveWaveBrief | null;
    schoolName: string;
    activeYearName: string | null;
    announcementEnabled?: boolean;
    selectionEnabled?: boolean;
    heroAltCard?: PortalHeroAltCardData;
    helpdeskWhatsapp?: string | null;
}

const SLIDE_THEME_BG: Record<string, { gradient: string; scrim: string; orbA: string; orbB: string }> = {
    teal: {
        gradient: 'from-[#142338] via-[#0e4e5c] to-[#018a8d]',
        scrim: 'from-[#0d192a]/92 via-[#0f3443]/72 to-[#016d6f]/45',
        orbA: 'bg-[#01dbdf]/25',
        orbB: 'bg-[#0ac282]/25',
    },
    navy: {
        gradient: 'from-[#11192b] via-[#243656] to-[#1a5d7a]',
        scrim: 'from-[#0e1525]/92 via-[#1d2d4a]/75 to-[#1a4a66]/45',
        orbA: 'bg-[#2dcee3]/25',
        orbB: 'bg-[#fe8a7d]/20',
    },
    emerald: {
        gradient: 'from-[#0d2827] via-[#0d5446] to-[#089e6a]',
        scrim: 'from-[#0a1f1e]/92 via-[#0c4036]/72 to-[#077d53]/45',
        orbA: 'bg-[#0df3a3]/22',
        orbB: 'bg-[#01a9ac]/25',
    },
    warm: {
        gradient: 'from-[#221f36] via-[#404E67] to-[#d96b43]',
        scrim: 'from-[#1a182b]/92 via-[#323d54]/74 to-[#b85835]/45',
        orbA: 'bg-[#fe9365]/28',
        orbB: 'bg-[#fe5d70]/22',
    },
};

function computeDaysRemaining(endDateIso: string | undefined): number | null {
    if (!endDateIso) return null;
    const parts = endDateIso.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    const end = new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59);
    const diffMs = end.getTime() - Date.now();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function SafePortalAction({ href, className, children }: { href: string; className: string; children: ReactNode }) {
    if (href.startsWith('#')) {
        return (
            <a href={href} className={className}>
                {children}
            </a>
        );
    }
    if (href.startsWith('https://wa.me/')) {
        return (
            <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
                {children}
            </a>
        );
    }
    return (
        <Link href={href} className={className}>
            {children}
        </Link>
    );
}

export function PortalHeroSlider({
    slides,
    autoplay,
    intervalMs,
    showQuickCheckWidget,
    isApplicant,
    openWave,
    schoolName,
    activeYearName,
    announcementEnabled = true,
    selectionEnabled = false,
    heroAltCard,
    helpdeskWhatsapp = null,
}: PortalHeroSliderProps) {
    const { formatDateLong, formatDateRange } = useDateFormat();
    const [activeIdx, setActiveIdx] = useState(0);
    const [paused, setPaused] = useState(false);
    const [quickQuery, setQuickQuery] = useState('');
    const touchStartXRef = useRef<number | null>(null);

    const safeSlides = useMemo<PortalSlideItem[]>(() => {
        const filtered =
            !announcementEnabled && slides.length > 0
                ? slides.filter((s) => {
                      const titleLower = s.title.toLowerCase();
                      const primaryLower = (s.cta_primary_url ?? '').trim().toLowerCase();
                      return (
                          !titleLower.includes('pengumuman') &&
                          !titleLower.includes('hasil seleksi') &&
                          !primaryLower.startsWith('/cek-status')
                      );
                  })
                : slides;
        if (filtered.length > 0) return filtered;
        return [
            {
                id: 0,
                badge: activeYearName ? `SPMB TA ${activeYearName}` : 'Portal SPMB',
                title: `Penerimaan Murid Baru ${schoolName}`,
                subtitle: announcementEnabled
                    ? 'Pantau informasi jadwal gelombang, daya tampung jurusan, persyaratan berkas, dan pengumuman penerimaan secara transparan.'
                    : 'Pantau informasi jadwal gelombang, pilihan jurusan, persyaratan berkas, dan alur pendaftaran secara praktis dan transparan.',
                cta_primary_label: 'Daftar Sekarang',
                cta_primary_url: '/daftar',
                cta_secondary_label: announcementEnabled ? 'Cek Pengumuman' : 'Lihat Jadwal & Alur',
                cta_secondary_url: announcementEnabled ? '/cek-status' : '#jadwal',
                image_url: null,
                theme_preset: 'teal',
                is_active: true,
                sort_order: 10,
            },
        ];
    }, [slides, schoolName, activeYearName, announcementEnabled]);

    const currentIdx = activeIdx >= safeSlides.length ? 0 : activeIdx;
    const hasMultiple = safeSlides.length > 1;
    const clampedInterval = Math.min(15000, Math.max(3000, intervalMs || 6000));

    const goNext = useCallback(() => {
        setActiveIdx((prev) => (prev + 1) % safeSlides.length);
    }, [safeSlides.length]);

    const goPrev = useCallback(() => {
        setActiveIdx((prev) => (prev - 1 + safeSlides.length) % safeSlides.length);
    }, [safeSlides.length]);

    useEffect(() => {
        if (!autoplay || paused || !hasMultiple) return;
        const timer = window.setInterval(() => {
            if (!document.hidden) {
                goNext();
            }
        }, clampedInterval);
        return () => window.clearInterval(timer);
    }, [autoplay, paused, hasMultiple, clampedInterval, goNext]);

    function handleTouchStart(event: TouchEvent<HTMLElement>) {
        touchStartXRef.current = event.touches[0]?.clientX ?? null;
    }

    function handleTouchEnd(event: TouchEvent<HTMLElement>) {
        if (touchStartXRef.current === null || !hasMultiple) return;
        const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
        const delta = endX - touchStartXRef.current;
        touchStartXRef.current = null;
        if (Math.abs(delta) < 42) return;
        if (delta < 0) {
            goNext();
        } else {
            goPrev();
        }
    }

    function handleQuickCheck(event: FormEvent) {
        event.preventDefault();
        const trimmed = quickQuery.trim();
        router.get('/cek-status', trimmed ? { q: trimmed } : {});
    }

    const daysLeft = useMemo(() => computeDaysRemaining(openWave?.registration_end_date), [openWave]);

    const resolvePrimaryHref = (url: string | null) => {
        const clean = url && !url.toLowerCase().startsWith('/admin') ? url : '/daftar';
        if (!announcementEnabled && clean.trim().toLowerCase().startsWith('/cek-status')) {
            return '#jadwal';
        }
        if (isApplicant && clean === '/daftar') return '/portal';
        return clean;
    };

    const resolvePrimaryLabel = (label: string | null, url: string | null) => {
        if (!announcementEnabled && (url ?? '').trim().toLowerCase().startsWith('/cek-status')) {
            const lowerLabel = (label ?? '').toLowerCase();
            if (!label || lowerLabel.includes('pengumuman') || lowerLabel.includes('status')) {
                return 'Lihat Jadwal & Alur';
            }
        }
        if (isApplicant && (!url || url === '/daftar')) {
            return 'Lanjutkan Formulir';
        }
        return label || 'Daftar Sekarang';
    };

    const resolveSecondaryAction = (label: string | null, url: string | null) => {
        if (!label || !url) return null;
        if (!announcementEnabled && url.trim().toLowerCase().startsWith('/cek-status')) {
            const lowerLabel = label.toLowerCase();
            const isAnnouncementCopy = lowerLabel.includes('pengumuman') || lowerLabel.includes('status');
            return {
                href: '#jadwal',
                label: isAnnouncementCopy ? 'Lihat Jadwal & Alur' : label,
            };
        }
        return { href: url, label };
    };

    const altWaHref = buildWhatsAppUrl(
        helpdeskWhatsapp,
        `Halo Panitia SPMB ${schoolName}, saya ingin bertanya mengenai informasi pendaftaran murid baru.`,
    );
    const altPoints =
        heroAltCard && heroAltCard.points.length > 0
            ? heroAltCard.points
            : [
                  'Pendaftaran mudah secara online langsung dari HP atau komputer.',
                  'Lengkapi biodata, pilihan jurusan, dan berkas persyaratan resmi.',
                  'Hubungi panitia SPMB melalui WhatsApp bila memerlukan bantuan.',
              ];

    return (
        <section
            id="beranda"
            aria-label="Sorotan Utama SPMB"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative isolate z-0 overflow-hidden bg-[#121c2d] text-white"
        >
            {/* Layered Slide Backgrounds */}
            <div className="absolute inset-0">
                {safeSlides.map((slide, idx) => {
                    const isActive = idx === currentIdx;
                    const theme = SLIDE_THEME_BG[slide.theme_preset] ?? SLIDE_THEME_BG.teal;
                    return (
                        <div
                            key={slide.id}
                            aria-hidden={!isActive}
                            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                                isActive ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'
                            }`}
                        >
                            {slide.image_url ? (
                                <>
                                    <img
                                        key={`${slide.id}-${isActive ? 'on' : 'off'}`}
                                        src={slide.image_url}
                                        alt=""
                                        className={`h-full w-full object-cover ${isActive ? 'spmb-ken-burns' : ''}`}
                                    />
                                    <div className={`absolute inset-0 bg-gradient-to-r ${theme.scrim}`} />
                                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b1322]/75 via-transparent to-black/20" />
                                </>
                            ) : (
                                <>
                                    <div className={`absolute inset-0 bg-gradient-to-br ${theme.gradient}`} />
                                    <div className="spmb-hero-grid-pattern absolute inset-0 opacity-60" />
                                    <div
                                        className={`absolute -top-24 -left-16 h-[380px] w-[380px] rounded-full blur-3xl ${theme.orbA}`}
                                    />
                                    <div
                                        className={`absolute right-[-6%] bottom-[-18%] h-[420px] w-[420px] rounded-full blur-3xl ${theme.orbB}`}
                                    />
                                    {/* Decorative Subtle Editorial Rings (100% Inline SVG) */}
                                    <svg
                                        className="pointer-events-none absolute top-0 right-0 h-full w-1/2 opacity-15"
                                        viewBox="0 0 600 600"
                                        fill="none"
                                        aria-hidden="true"
                                    >
                                        <circle cx="480" cy="140" r="210" stroke="white" strokeWidth="1.2" />
                                        <circle
                                            cx="480"
                                            cy="140"
                                            r="145"
                                            stroke="white"
                                            strokeWidth="1"
                                            strokeDasharray="6 8"
                                        />
                                        <circle cx="420" cy="460" r="180" stroke="white" strokeWidth="1" />
                                    </svg>
                                </>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Foreground Stage — calibrated for HD (1366x768), Full HD (1920x1080), & Mobile (360px+) */}
            <div className="relative z-20 mx-auto max-w-7xl px-4 pt-9 pb-16 sm:px-6 sm:pt-12 sm:pb-20 lg:px-8 lg:pt-14 lg:pb-24 xl:pt-16 xl:pb-24 2xl:max-w-[1400px] 2xl:px-10 2xl:pt-20 2xl:pb-28">
                <div
                    className={`grid grid-cols-1 items-center gap-7 lg:gap-10 ${
                        showQuickCheckWidget ? 'lg:grid-cols-12' : ''
                    }`}
                >
                    {/* Slide Editorial Copy — CSS Grid Stack locks height to tallest slide for 0px layout shift */}
                    <div
                        className={`grid min-h-[250px] items-center sm:min-h-[280px] lg:min-h-[300px] 2xl:min-h-[330px] ${
                            showQuickCheckWidget ? 'lg:col-span-7' : 'max-w-3xl'
                        }`}
                    >
                        {safeSlides.map((slide, idx) => {
                            const isActive = idx === currentIdx;
                            const HeadingTag = isActive ? 'h1' : 'h2';
                            return (
                                <div
                                    key={slide.id}
                                    aria-hidden={!isActive}
                                    className={`col-start-1 row-start-1 flex flex-col justify-center transition-[opacity,transform,visibility] duration-500 ease-out ${
                                        isActive
                                            ? 'visible z-10 translate-y-0 opacity-100'
                                            : 'pointer-events-none invisible z-0 translate-y-2.5 opacity-0'
                                    }`}
                                >
                                    <div className="flex flex-wrap items-center gap-2">
                                        {slide.badge && (
                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-3.5 py-1 text-[11.5px] font-bold tracking-wide text-white uppercase backdrop-blur-sm">
                                                <Sparkles className="h-3.5 w-3.5 text-[#0df3a3]" />
                                                <span>{slide.badge}</span>
                                            </span>
                                        )}
                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0ac282] px-3.5 py-1 text-[11.5px] font-bold text-white shadow-sm">
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            {openWave && openWave.is_paid_registration
                                                ? `Biaya Pendaftaran Rp ${Number(openWave.registration_fee).toLocaleString('id-ID')}`
                                                : 'Pendaftaran Gratis'}
                                        </span>
                                    </div>

                                    <HeadingTag className="portal-hero-title mt-4 mb-3 line-clamp-3 font-extrabold tracking-tight text-white">
                                        {slide.title}
                                    </HeadingTag>

                                    {slide.subtitle && (
                                        <p className="portal-hero-subtitle mt-0 mb-0 line-clamp-3 max-w-2xl leading-relaxed text-white/88">
                                            {slide.subtitle}
                                        </p>
                                    )}

                                    <div className="mt-7 flex flex-wrap items-center gap-3">
                                        {(slide.cta_primary_label || slide.cta_primary_url) && (
                                            <SafePortalAction
                                                href={resolvePrimaryHref(slide.cta_primary_url)}
                                                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#0ac282] to-[#01a9ac] px-6 py-3 text-[13.5px] font-bold text-white shadow-lg shadow-black/20 transition-all hover:-translate-y-0.5 hover:brightness-105"
                                            >
                                                <span>
                                                    {resolvePrimaryLabel(
                                                        slide.cta_primary_label,
                                                        slide.cta_primary_url,
                                                    )}
                                                </span>
                                                <ArrowRight className="h-4 w-4" />
                                            </SafePortalAction>
                                        )}

                                        {(() => {
                                            const sec = resolveSecondaryAction(
                                                slide.cta_secondary_label,
                                                slide.cta_secondary_url,
                                            );
                                            if (!sec) return null;
                                            return (
                                                <SafePortalAction
                                                    href={sec.href}
                                                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/35 bg-white/12 px-5 py-3 text-[13.5px] font-semibold text-white backdrop-blur-sm transition-all hover:bg-white hover:text-[#1e293b]"
                                                >
                                                    <span>{sec.label}</span>
                                                </SafePortalAction>
                                            );
                                        })()}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Live Wave Status & Quick Check Glass Widget */}
                    {showQuickCheckWidget && (
                        <div className="lg:col-span-5">
                            <div className="rounded-2xl border border-white/20 bg-white/10 p-5 shadow-2xl backdrop-blur-md sm:p-6">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3.5">
                                    <div className="flex items-center gap-2">
                                        <span className="relative flex h-2.5 w-2.5">
                                            <span
                                                className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                                                    openWave?.status === 'open'
                                                        ? 'animate-ping bg-[#0df3a3]'
                                                        : 'bg-white/40'
                                                }`}
                                            />
                                            <span
                                                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                                                    openWave?.status === 'open' ? 'bg-[#0ac282]' : 'bg-[#fe9365]'
                                                }`}
                                            />
                                        </span>
                                        <span className="text-[12px] font-bold tracking-wide text-white/95 uppercase">
                                            {openWave?.status === 'open'
                                                ? 'Pendaftaran Sedang Dibuka'
                                                : 'Informasi Gelombang SPMB'}
                                        </span>
                                    </div>
                                    {openWave?.status === 'open' && daysLeft !== null && daysLeft >= 0 && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-[#0df3a3]">
                                            <Clock className="h-3 w-3" />
                                            <span>{daysLeft === 0 ? 'Hari Terakhir' : `${daysLeft} Hari Lagi`}</span>
                                        </span>
                                    )}
                                </div>

                                {openWave ? (
                                    <div className="mt-4 space-y-3">
                                        <div>
                                            <div className="text-[16px] font-bold text-white">{openWave.name}</div>
                                            <div className="mt-1 flex items-center gap-1.5 text-[12.5px] text-white/80">
                                                <CalendarRange className="h-3.5 w-3.5 shrink-0 text-[#0df3a3]" />
                                                <span>
                                                    {formatDateRange(
                                                        openWave.registration_start_date,
                                                        openWave.registration_end_date,
                                                        true,
                                                    )}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2.5">
                                            <div className="rounded-xl border border-white/12 bg-black/15 px-3 py-2.5">
                                                <div className="text-[10.5px] font-semibold text-white/65 uppercase">
                                                    {announcementEnabled && openWave.announcement_date
                                                        ? 'Pengumuman'
                                                        : 'Status Pendaftaran'}
                                                </div>
                                                <div className="mt-0.5 text-[12.5px] font-bold text-white">
                                                    {announcementEnabled && openWave.announcement_date
                                                        ? formatDateLong(openWave.announcement_date)
                                                        : openWave.status === 'open'
                                                          ? 'Dibuka Online'
                                                          : openWave.status === 'closed'
                                                            ? 'Ditutup'
                                                            : 'Terjadwal'}
                                                </div>
                                            </div>
                                            <div className="rounded-xl border border-white/12 bg-black/15 px-3 py-2.5">
                                                <div className="text-[10.5px] font-semibold text-white/65 uppercase">
                                                    Biaya Pendaftaran
                                                </div>
                                                <div className="mt-0.5 text-[12.5px] font-bold text-[#0df3a3]">
                                                    {openWave.is_paid_registration
                                                        ? `Rp ${Number(openWave.registration_fee).toLocaleString('id-ID')}`
                                                        : 'Gratis'}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="mt-3 mb-0 text-[13px] text-white/80">
                                        Jadwal gelombang pendaftaran akan segera diumumkan oleh panitia sekolah.
                                    </p>
                                )}

                                {/* Quick Status Lookup OR Alternative Info Card */}
                                {announcementEnabled ? (
                                    <form
                                        onSubmit={handleQuickCheck}
                                        noValidate
                                        className="mt-4 border-t border-white/15 pt-4"
                                    >
                                        <label
                                            htmlFor="hero-quick-status"
                                            className="mb-2 block text-[12px] font-bold text-white/90"
                                        >
                                            {selectionEnabled ? 'Cek Status & Hasil Seleksi' : 'Cek Status Pendaftaran'}
                                        </label>
                                        <div className="flex gap-2">
                                            <input
                                                id="hero-quick-status"
                                                type="text"
                                                value={quickQuery}
                                                onChange={(e) => setQuickQuery(e.target.value)}
                                                placeholder="No. Pendaftaran / NISN..."
                                                className="min-w-0 flex-1 rounded-xl border border-white/25 bg-white/15 px-3.5 py-2.5 text-[13px] text-white placeholder-white/60 backdrop-blur-sm outline-none focus:border-[#0df3a3] focus:bg-white/20"
                                            />
                                            <button
                                                type="submit"
                                                aria-label="Cari Status Pendaftaran"
                                                className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-white px-4 text-[13px] font-bold text-[#1f2937] shadow-sm transition-all hover:bg-[#0df3a3] hover:text-[#0d2827]"
                                            >
                                                <Search className="h-4 w-4" />
                                                <span>Cek</span>
                                            </button>
                                        </div>
                                    </form>
                                ) : (
                                    <div className="mt-4 border-t border-white/15 pt-4">
                                        <div className="flex items-center gap-2 text-[12.5px] font-bold text-white">
                                            <Info className="h-4 w-4 shrink-0 text-[#0df3a3]" />
                                            <span>{heroAltCard?.title || 'Informasi & Layanan Pendaftaran'}</span>
                                        </div>
                                        {heroAltCard?.subtitle && (
                                            <p className="mt-1 mb-0 text-[12px] leading-relaxed text-white/80">
                                                {heroAltCard.subtitle}
                                            </p>
                                        )}
                                        <ul className="mt-2.5 mb-0 list-none space-y-1.5 p-0 text-[12px] text-white/90">
                                            {altPoints.slice(0, 4).map((pt, idx) => (
                                                <li key={idx} className="flex items-start gap-2">
                                                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0df3a3]" />
                                                    <span className="leading-snug">{pt}</span>
                                                </li>
                                            ))}
                                        </ul>
                                        <div className="mt-3.5 flex flex-wrap gap-2">
                                            <Link
                                                href={isApplicant ? '/portal' : '/daftar'}
                                                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#16253b] shadow-sm transition-all hover:bg-[#0df3a3]"
                                            >
                                                <UserPlus className="h-3.5 w-3.5" />
                                                <span>{isApplicant ? 'Buka Portal' : 'Daftar Online'}</span>
                                            </Link>
                                            {altWaHref ? (
                                                <a
                                                    href={altWaHref}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-[#25D366]/90 px-3.5 py-2 text-[12.5px] font-bold text-white transition-all hover:bg-[#25D366]"
                                                >
                                                    <WhatsAppIcon className="h-3.5 w-3.5" />
                                                    <span>Tanya Panitia</span>
                                                </a>
                                            ) : (
                                                <a
                                                    href="#jurusan"
                                                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-3.5 py-2 text-[12.5px] font-bold text-white transition-all hover:bg-white/20"
                                                >
                                                    <span>Lihat Jurusan</span>
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Slider Navigation & Progress Controls */}
                {hasMultiple && (
                    <div className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5">
                        {/* Progress Indicators */}
                        <div className="flex items-center gap-2" role="tablist" aria-label="Pilih Slide">
                            {safeSlides.map((slide, idx) => {
                                const active = idx === currentIdx;
                                return (
                                    <button
                                        key={slide.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        aria-label={`Slide ${idx + 1}: ${slide.title}`}
                                        onClick={() => setActiveIdx(idx)}
                                        className={`relative h-2 cursor-pointer overflow-hidden rounded-full transition-all duration-300 ${
                                            active ? 'w-12 bg-white/30' : 'w-3 bg-white/35 hover:bg-white/60'
                                        }`}
                                    >
                                        {active && (
                                            <span
                                                key={`prog-${currentIdx}-${paused ? 'p' : 'r'}`}
                                                className={`absolute inset-0 rounded-full bg-white ${
                                                    autoplay && !paused ? 'spmb-slide-progress' : ''
                                                }`}
                                                style={
                                                    autoplay && !paused
                                                        ? { animationDuration: `${clampedInterval}ms` }
                                                        : undefined
                                                }
                                            />
                                        )}
                                    </button>
                                );
                            })}
                            <span className="ml-2 font-mono text-[11.5px] font-semibold text-white/75">
                                {String(currentIdx + 1).padStart(2, '0')} / {String(safeSlides.length).padStart(2, '0')}
                            </span>
                        </div>

                        {/* Prev / Pause / Next Controls */}
                        <div className="flex items-center gap-2">
                            {autoplay && (
                                <button
                                    type="button"
                                    onClick={() => setPaused((p) => !p)}
                                    aria-label={paused ? 'Lanjutkan Autoplay Slider' : 'Jeda Autoplay Slider'}
                                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                                >
                                    {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={goPrev}
                                aria-label="Slide Sebelumnya"
                                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                onClick={goNext}
                                aria-label="Slide Berikutnya"
                                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                            >
                                <ChevronRight className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
