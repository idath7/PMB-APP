import { Link } from '@inertiajs/react';
import { ArrowRight, Megaphone, Sparkles } from 'lucide-react';
import type { PortalBannerItem } from '../../types/spmb';

interface PortalPromoBannersProps {
    title: string;
    banners: PortalBannerItem[];
    isApplicant: boolean;
    announcementEnabled?: boolean;
}

const ACCENT_STYLES: Record<string, { gradient: string; badgeBg: string; borderHover: string; ctaClass: string }> = {
    teal: {
        gradient: 'from-[#01a9ac] via-[#0d7d8a] to-[#233952]',
        badgeBg: 'bg-[#01a9ac]/15 text-[#01a9ac]',
        borderHover: 'hover:border-[#01a9ac]/60',
        ctaClass: 'text-[#01a9ac] hover:text-[#018e91]',
    },
    emerald: {
        gradient: 'from-[#0ac282] via-[#0d8b6b] to-[#134443]',
        badgeBg: 'bg-[#0ac282]/15 text-[#0ac282]',
        borderHover: 'hover:border-[#0ac282]/60',
        ctaClass: 'text-[#0ac282] hover:text-[#079665]',
    },
    orange: {
        gradient: 'from-[#fe9365] via-[#e26c47] to-[#404E67]',
        badgeBg: 'bg-[#fe9365]/15 text-[#e66f3d]',
        borderHover: 'hover:border-[#fe9365]/60',
        ctaClass: 'text-[#e66f3d] hover:text-[#c95729]',
    },
    coral: {
        gradient: 'from-[#fe5d70] via-[#d94763] to-[#3a3652]',
        badgeBg: 'bg-[#fe5d70]/15 text-[#fe5d70]',
        borderHover: 'hover:border-[#fe5d70]/60',
        ctaClass: 'text-[#fe5d70] hover:text-[#df3c50]',
    },
    navy: {
        gradient: 'from-[#404E67] via-[#2b3b57] to-[#01a9ac]',
        badgeBg: 'bg-[#404E67]/15 text-[#404E67] dark:bg-white/15 dark:text-white',
        borderHover: 'hover:border-[#01a9ac]/60',
        ctaClass: 'text-[#01a9ac] hover:text-[#018e91]',
    },
};

function BannerActionLink({
    label,
    url,
    isApplicant,
    announcementEnabled = true,
    className,
}: {
    label: string;
    url: string;
    isApplicant: boolean;
    announcementEnabled?: boolean;
    className: string;
}) {
    const safeUrl = url.toLowerCase().startsWith('/admin') ? '/' : url;
    const isHiddenAnnouncement = !announcementEnabled && safeUrl.toLowerCase().startsWith('/cek-status');
    const finalHref = isHiddenAnnouncement ? '#jadwal' : isApplicant && safeUrl === '/daftar' ? '/portal' : safeUrl;
    const finalLabel =
        isHiddenAnnouncement && (label.toLowerCase().includes('pengumuman') || label.toLowerCase().includes('status'))
            ? 'Lihat Jadwal SPMB'
            : label;

    if (finalHref.startsWith('#')) {
        return (
            <a href={finalHref} className={className}>
                <span>{finalLabel}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </a>
        );
    }
    if (finalHref.startsWith('https://wa.me/')) {
        return (
            <a href={finalHref} target="_blank" rel="noopener noreferrer" className={className}>
                <span>{finalLabel}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </a>
        );
    }
    return (
        <Link href={finalHref} className={className}>
            <span>{finalLabel}</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
    );
}

export function PortalPromoBanners({
    title,
    banners,
    isApplicant,
    announcementEnabled = true,
}: PortalPromoBannersProps) {
    if (banners.length === 0) return null;

    // Single Banner: Wide Editorial Showcase Card
    if (banners.length === 1) {
        const banner = banners[0];
        const accent = ACCENT_STYLES[banner.accent_theme] ?? ACCENT_STYLES.teal;

        return (
            <section id="banner" className="scroll-mt-24">
                <div
                    className={`group overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] transition-all duration-300 ${accent.borderHover}`}
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="grid grid-cols-1 lg:grid-cols-12">
                        <div className="relative min-h-[220px] overflow-hidden lg:col-span-5">
                            {banner.image_url ? (
                                <img
                                    src={banner.image_url}
                                    alt={banner.title}
                                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                />
                            ) : (
                                <div
                                    className={`relative flex h-full w-full items-center justify-center bg-gradient-to-br p-8 text-white ${accent.gradient}`}
                                >
                                    <div className="spmb-hero-grid-pattern absolute inset-0 opacity-50" />
                                    <div className="relative flex flex-col items-center text-center">
                                        <span className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 bg-white/15 backdrop-blur-sm">
                                            <Megaphone className="h-8 w-8 text-white" />
                                        </span>
                                        <span className="text-[12px] font-bold tracking-widest text-white/85 uppercase">
                                            {banner.badge || title}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
                            {banner.badge && (
                                <span
                                    className={`mb-3 inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold ${accent.badgeBg}`}
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    <span>{banner.badge}</span>
                                </span>
                            )}
                            <h2 className="mt-0 mb-2.5 text-[21px] leading-snug font-extrabold text-[var(--text-heading)] sm:text-[24px]">
                                {banner.title}
                            </h2>
                            {banner.description && (
                                <p className="mt-0 mb-5 text-[14px] leading-relaxed text-[var(--text-muted)]">
                                    {banner.description}
                                </p>
                            )}
                            {banner.cta_label && banner.cta_url && (
                                <BannerActionLink
                                    label={banner.cta_label}
                                    url={banner.cta_url}
                                    isApplicant={isApplicant}
                                    announcementEnabled={announcementEnabled}
                                    className="inline-flex w-fit items-center gap-2 rounded-xl bg-gradient-to-r from-[#01a9ac] to-[#0ac282] px-5 py-2.5 text-[13px] font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                                />
                            )}
                        </div>
                    </div>
                </div>
            </section>
        );
    }

    // Multiple Banners: Adaptive Visual Card Grid
    const gridCols = banners.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3';

    return (
        <section id="banner" className="scroll-mt-24 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#01a9ac] uppercase">
                        <Megaphone className="h-3.5 w-3.5" />
                        <span>Sorotan & Banner</span>
                    </span>
                    <h2 className="portal-heading-lg mt-1 mb-0 font-extrabold tracking-tight text-[var(--text-heading)]">
                        {title}
                    </h2>
                </div>
            </div>

            <div className={`grid grid-cols-1 gap-5 ${gridCols}`}>
                {banners.map((banner) => {
                    const accent = ACCENT_STYLES[banner.accent_theme] ?? ACCENT_STYLES.teal;
                    return (
                        <article
                            key={banner.id}
                            className={`group flex flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${accent.borderHover}`}
                            style={{ boxShadow: 'var(--shadow-card)' }}
                        >
                            {/* Visual Banner Header */}
                            <div className="relative aspect-[16/8] w-full overflow-hidden">
                                {banner.image_url ? (
                                    <>
                                        <img
                                            src={banner.image_url}
                                            alt={banner.title}
                                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                                    </>
                                ) : (
                                    <div
                                        className={`relative flex h-full w-full items-end bg-gradient-to-br p-5 text-white ${accent.gradient}`}
                                    >
                                        <div className="spmb-hero-grid-pattern absolute inset-0 opacity-50" />
                                        <svg
                                            className="pointer-events-none absolute -top-6 -right-6 h-40 w-40 opacity-20"
                                            viewBox="0 0 200 200"
                                            fill="none"
                                            aria-hidden="true"
                                        >
                                            <circle cx="110" cy="90" r="78" stroke="white" strokeWidth="2" />
                                            <circle
                                                cx="110"
                                                cy="90"
                                                r="48"
                                                stroke="white"
                                                strokeWidth="1.5"
                                                strokeDasharray="5 6"
                                            />
                                        </svg>
                                        <span className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-white/15 backdrop-blur-sm">
                                            <Sparkles className="h-5 w-5 text-white" />
                                        </span>
                                    </div>
                                )}

                                {banner.badge && (
                                    <span className="absolute top-3.5 left-3.5 rounded-full bg-black/50 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                                        {banner.badge}
                                    </span>
                                )}
                            </div>

                            {/* Banner Content */}
                            <div className="flex flex-1 flex-col p-5 sm:p-6">
                                <h3 className="mt-0 mb-2 text-[16.5px] leading-snug font-bold text-[var(--text-heading)]">
                                    {banner.title}
                                </h3>
                                {banner.description && (
                                    <p className="mt-0 mb-4 flex-1 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                                        {banner.description}
                                    </p>
                                )}
                                {banner.cta_label && banner.cta_url && (
                                    <div className="pt-2">
                                        <BannerActionLink
                                            label={banner.cta_label}
                                            url={banner.cta_url}
                                            isApplicant={isApplicant}
                                            announcementEnabled={announcementEnabled}
                                            className={`inline-flex items-center gap-1.5 text-[13px] font-bold transition-colors ${accent.ctaClass}`}
                                        />
                                    </div>
                                )}
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
