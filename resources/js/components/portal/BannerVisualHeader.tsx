import { Megaphone, Sparkles } from 'lucide-react';
import { resolveBannerAccentTheme } from '../../lib/portalBannerTemplates';
import type { BannerVisualPattern } from '../../lib/portalBannerTemplates';

interface BannerVisualHeaderProps {
    accentTheme: string;
    imageUrl?: string | null;
    alt?: string;
    badge?: string | null;
    variant?: 'card' | 'wide';
    wideCaption?: string;
    showBadgePill?: boolean;
}

function BannerPatternSvg({ pattern }: { pattern: BannerVisualPattern }) {
    if (pattern === 'islamic') {
        return (
            <svg
                className="pointer-events-none absolute -top-4 -right-4 h-44 w-44 opacity-22"
                viewBox="0 0 200 200"
                fill="none"
                aria-hidden="true"
            >
                <g transform="translate(118 92)" stroke="white" strokeWidth="1.6">
                    <rect x="-46" y="-46" width="92" height="92" />
                    <rect x="-46" y="-46" width="92" height="92" transform="rotate(45)" />
                    <circle r="72" strokeDasharray="5 6" opacity="0.75" />
                </g>
            </svg>
        );
    }

    if (pattern === 'arc') {
        return (
            <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-22"
                viewBox="0 0 360 180"
                fill="none"
                preserveAspectRatio="xMaxYMid slice"
                aria-hidden="true"
            >
                <path d="M190 -20C225 75 280 125 380 140" stroke="white" strokeWidth="1.8" />
                <path d="M150 -20C190 95 255 150 380 170" stroke="white" strokeWidth="1.3" strokeDasharray="6 6" />
                <circle cx="290" cy="90" r="36" stroke="white" strokeWidth="1.4" />
            </svg>
        );
    }

    if (pattern === 'diagonal') {
        return (
            <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
                viewBox="0 0 360 180"
                fill="none"
                preserveAspectRatio="xMaxYMid slice"
                aria-hidden="true"
            >
                <path d="M235 0L160 180 M275 0L200 180 M320 0L245 180" stroke="white" strokeWidth="1.6" />
                <polygon points="265,24 335,24 305,105 235,105" fill="white" fillOpacity="0.12" stroke="white" />
            </svg>
        );
    }

    if (pattern === 'grid') {
        return (
            <svg
                className="pointer-events-none absolute top-0 right-0 h-full w-3/5 opacity-20"
                viewBox="0 0 240 180"
                fill="none"
                aria-hidden="true"
            >
                <rect x="95" y="18" width="120" height="120" stroke="white" strokeWidth="1.4" />
                <rect x="125" y="48" width="90" height="90" stroke="white" strokeWidth="1.2" strokeDasharray="5 5" />
                <circle cx="125" cy="48" r="4" fill="white" />
                <circle cx="215" cy="138" r="4" fill="white" />
            </svg>
        );
    }

    if (pattern === 'stars') {
        return (
            <svg
                className="pointer-events-none absolute top-0 right-0 h-full w-3/5 opacity-24"
                viewBox="0 0 240 180"
                fill="none"
                aria-hidden="true"
            >
                <path
                    d="M168 32L174 52L194 58L174 64L168 84L162 64L142 58L162 52Z"
                    fill="white"
                    fillOpacity="0.22"
                    stroke="white"
                    strokeWidth="1.4"
                />
                <path
                    d="M112 106L116 118L128 122L116 126L112 138L108 126L96 122L108 118Z"
                    fill="white"
                    fillOpacity="0.4"
                />
                <circle cx="168" cy="58" r="52" stroke="white" strokeWidth="1.2" strokeDasharray="4 6" />
            </svg>
        );
    }

    if (pattern === 'waves') {
        return (
            <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-22"
                viewBox="0 0 360 180"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
            >
                <path d="M0 128C90 98 175 156 265 118C310 100 340 106 360 96" stroke="white" strokeWidth="1.6" />
                <path
                    d="M0 150C95 120 180 176 272 138C314 120 342 126 360 118"
                    stroke="white"
                    strokeWidth="1.2"
                    strokeDasharray="5 6"
                />
                <circle cx="265" cy="118" r="4" fill="white" />
            </svg>
        );
    }

    if (pattern === 'frame') {
        return (
            <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-24"
                viewBox="0 0 360 180"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
            >
                <rect x="14" y="14" width="332" height="152" rx="10" stroke="white" strokeWidth="1.1" opacity="0.55" />
                <path d="M245 26H334V96" stroke="white" strokeWidth="1.7" />
                <path d="M268 38H322V82" stroke="white" strokeWidth="1.1" strokeDasharray="4 5" />
            </svg>
        );
    }

    // Default 'rings'
    return (
        <svg
            className="pointer-events-none absolute -top-6 -right-6 h-40 w-40 opacity-20"
            viewBox="0 0 200 200"
            fill="none"
            aria-hidden="true"
        >
            <circle cx="110" cy="90" r="78" stroke="white" strokeWidth="2" />
            <circle cx="110" cy="90" r="48" stroke="white" strokeWidth="1.5" strokeDasharray="5 6" />
        </svg>
    );
}

/**
 * Shared 100% offline visual header renderer for Banner Informasi across the public landing page,
 * Admin Portal Manager list cards, live modal preview, and template gallery.
 */
export function BannerVisualHeader({
    accentTheme,
    imageUrl,
    alt = '',
    badge,
    variant = 'card',
    wideCaption,
    showBadgePill = true,
}: BannerVisualHeaderProps) {
    const accent = resolveBannerAccentTheme(accentTheme);

    if (imageUrl) {
        return (
            <>
                <img
                    src={imageUrl}
                    alt={alt}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                {variant === 'card' && (
                    <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                )}
                {showBadgePill && badge && variant === 'card' && (
                    <span className="absolute top-3 left-3 rounded-full bg-black/50 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                        {badge}
                    </span>
                )}
            </>
        );
    }

    if (variant === 'wide') {
        return (
            <div
                className={`relative flex h-full w-full items-center justify-center bg-gradient-to-br p-8 text-white ${accent.gradient}`}
            >
                <div className="spmb-hero-grid-pattern absolute inset-0 opacity-50" />
                <BannerPatternSvg pattern={accent.pattern} />
                <div className="relative z-10 flex flex-col items-center text-center">
                    <span className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 bg-white/15 backdrop-blur-sm">
                        <Megaphone className="h-8 w-8 text-white" />
                    </span>
                    <span className="text-[12px] font-bold tracking-widest text-white/85 uppercase">
                        {badge || wideCaption || accent.shortLabel}
                    </span>
                </div>
            </div>
        );
    }

    return (
        <div
            className={`relative flex h-full w-full items-end bg-gradient-to-br p-4 text-white sm:p-5 ${accent.gradient}`}
        >
            <div className="spmb-hero-grid-pattern absolute inset-0 opacity-50" />
            <BannerPatternSvg pattern={accent.pattern} />
            <span className="relative z-10 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/15 backdrop-blur-sm">
                <Sparkles className="h-5 w-5 text-white" />
            </span>
            {showBadgePill && badge && (
                <span className="absolute top-3 left-3 z-10 rounded-full bg-black/45 px-2.5 py-0.5 text-[10.5px] font-bold text-white backdrop-blur-md">
                    {badge}
                </span>
            )}
        </div>
    );
}
