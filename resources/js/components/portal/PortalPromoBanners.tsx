import { Link } from '@inertiajs/react';
import { ArrowRight, Megaphone, Sparkles } from 'lucide-react';
import { resolveBannerAccentTheme } from '../../lib/portalBannerTemplates';
import type { PortalBannerItem } from '../../types/spmb';
import { BannerVisualHeader } from './BannerVisualHeader';

interface PortalPromoBannersProps {
    title: string;
    banners: PortalBannerItem[];
    isApplicant: boolean;
    announcementEnabled?: boolean;
}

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
        const accent = resolveBannerAccentTheme(banner.accent_theme);

        return (
            <section id="banner" className="scroll-mt-24">
                <div
                    className={`group overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] transition-all duration-300 ${accent.borderHover}`}
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="grid grid-cols-1 lg:grid-cols-12">
                        <div className="relative min-h-[220px] overflow-hidden lg:col-span-5">
                            <BannerVisualHeader
                                accentTheme={banner.accent_theme}
                                imageUrl={banner.image_url}
                                alt={banner.title}
                                badge={banner.badge}
                                variant="wide"
                                wideCaption={title}
                            />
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
                    const accent = resolveBannerAccentTheme(banner.accent_theme);
                    return (
                        <article
                            key={banner.id}
                            className={`group flex flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${accent.borderHover}`}
                            style={{ boxShadow: 'var(--shadow-card)' }}
                        >
                            {/* Visual Banner Header */}
                            <div className="relative aspect-[16/8] w-full overflow-hidden">
                                <BannerVisualHeader
                                    accentTheme={banner.accent_theme}
                                    imageUrl={banner.image_url}
                                    alt={banner.title}
                                    badge={banner.badge}
                                    variant="card"
                                />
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
