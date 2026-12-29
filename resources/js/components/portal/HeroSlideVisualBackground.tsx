import { resolveHeroSlideTheme } from '../../lib/heroSlideTemplates';
import type { HeroSlidePattern } from '../../lib/heroSlideTemplates';

interface HeroSlideVisualBackgroundProps {
    themePreset: string;
    imageUrl?: string | null;
    kenBurns?: boolean;
    compact?: boolean;
}

function SlidePatternSvg({ pattern }: { pattern: HeroSlidePattern }) {
    if (pattern === 'islamic') {
        return (
            <svg
                className="pointer-events-none absolute top-0 right-0 h-full w-3/5 opacity-18"
                viewBox="0 0 600 600"
                fill="none"
                aria-hidden="true"
            >
                <g transform="translate(420 280)" stroke="white" strokeWidth="1.2">
                    <rect x="-110" y="-110" width="220" height="220" />
                    <rect x="-110" y="-110" width="220" height="220" transform="rotate(45)" />
                    <rect x="-72" y="-72" width="144" height="144" strokeDasharray="5 6" />
                    <rect x="-72" y="-72" width="144" height="144" transform="rotate(45)" strokeDasharray="5 6" />
                    <circle r="175" strokeWidth="1" opacity="0.7" />
                    <circle r="225" strokeWidth="1" strokeDasharray="8 10" opacity="0.55" />
                </g>
            </svg>
        );
    }

    if (pattern === 'grid') {
        return (
            <svg
                className="pointer-events-none absolute top-0 right-0 h-full w-3/5 opacity-16"
                viewBox="0 0 600 600"
                fill="none"
                aria-hidden="true"
            >
                <path
                    d="M220 40H560V380H220Z M280 100H520V340H280Z M340 160H480V300H340Z"
                    stroke="white"
                    strokeWidth="1.1"
                />
                <path d="M180 480L580 80 M260 540L580 220" stroke="white" strokeWidth="1" strokeDasharray="6 8" />
                <circle cx="520" cy="100" r="5" fill="white" />
                <circle cx="280" cy="340" r="4" fill="white" />
                <circle cx="480" cy="300" r="4" fill="white" />
            </svg>
        );
    }

    if (pattern === 'arc') {
        return (
            <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-18"
                viewBox="0 0 800 500"
                fill="none"
                preserveAspectRatio="xMaxYMid slice"
                aria-hidden="true"
            >
                <path d="M460 -40C520 150 630 270 840 310" stroke="white" strokeWidth="1.5" />
                <path d="M400 -40C470 190 600 330 840 380" stroke="white" strokeWidth="1.2" strokeDasharray="7 8" />
                <path d="M540 -40C590 110 680 205 840 235" stroke="white" strokeWidth="1.2" />
                <circle cx="655" cy="245" r="76" stroke="white" strokeWidth="1.1" />
            </svg>
        );
    }

    if (pattern === 'stars') {
        return (
            <svg
                className="pointer-events-none absolute top-0 right-0 h-full w-3/5 opacity-20"
                viewBox="0 0 600 600"
                fill="none"
                aria-hidden="true"
            >
                <path
                    d="M440 110L452 146L488 158L452 170L440 206L428 170L392 158L428 146Z"
                    stroke="white"
                    strokeWidth="1.4"
                    fill="white"
                    fillOpacity="0.16"
                />
                <path
                    d="M310 290L318 314L342 322L318 330L310 354L302 330L278 322L302 314Z"
                    stroke="white"
                    strokeWidth="1.2"
                    fill="white"
                    fillOpacity="0.14"
                />
                <path
                    d="M500 370L506 388L524 394L506 400L500 418L494 400L476 394L494 388Z"
                    fill="white"
                    fillOpacity="0.45"
                />
                <circle cx="440" cy="158" r="115" stroke="white" strokeWidth="1" strokeDasharray="5 8" />
                <circle cx="440" cy="158" r="185" stroke="white" strokeWidth="1" opacity="0.6" />
            </svg>
        );
    }

    if (pattern === 'diagonal') {
        return (
            <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-16"
                viewBox="0 0 800 500"
                fill="none"
                preserveAspectRatio="xMaxYMid slice"
                aria-hidden="true"
            >
                <path d="M520 0L340 500" stroke="white" strokeWidth="1.4" />
                <path d="M585 0L405 500" stroke="white" strokeWidth="1.2" strokeDasharray="8 8" />
                <path d="M660 0L480 500" stroke="white" strokeWidth="1.8" opacity="0.8" />
                <path d="M745 0L565 500" stroke="white" strokeWidth="1.2" />
                <polygon points="620,75 745,75 685,245 560,245" fill="white" fillOpacity="0.08" stroke="white" />
            </svg>
        );
    }

    if (pattern === 'waves') {
        return (
            <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-18"
                viewBox="0 0 800 500"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
            >
                <path d="M0 370C160 310 310 430 480 360C620 302 710 330 800 290" stroke="white" strokeWidth="1.5" />
                <path
                    d="M0 415C180 355 330 475 510 398C645 340 725 368 800 332"
                    stroke="white"
                    strokeWidth="1.2"
                    strokeDasharray="6 7"
                />
                <path
                    d="M280 95C420 55 540 165 695 110C745 92 775 96 800 88"
                    stroke="white"
                    strokeWidth="1.1"
                    opacity="0.7"
                />
                <circle cx="480" cy="360" r="5" fill="white" />
                <circle cx="695" cy="110" r="4.5" fill="white" />
            </svg>
        );
    }

    if (pattern === 'frame') {
        return (
            <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
                viewBox="0 0 800 500"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
            >
                <rect x="26" y="24" width="748" height="452" rx="14" stroke="white" strokeWidth="1" opacity="0.45" />
                <path d="M520 52H744V210" stroke="white" strokeWidth="1.6" />
                <path d="M560 72H724V185" stroke="white" strokeWidth="1" strokeDasharray="5 6" />
                <path d="M620 448H744V340" stroke="white" strokeWidth="1.4" />
                <circle cx="724" cy="72" r="4" fill="white" />
            </svg>
        );
    }

    // Default 'rings'
    return (
        <svg
            className="pointer-events-none absolute top-0 right-0 h-full w-1/2 opacity-15"
            viewBox="0 0 600 600"
            fill="none"
            aria-hidden="true"
        >
            <circle cx="480" cy="140" r="210" stroke="white" strokeWidth="1.2" />
            <circle cx="480" cy="140" r="145" stroke="white" strokeWidth="1" strokeDasharray="6 8" />
            <circle cx="420" cy="460" r="180" stroke="white" strokeWidth="1" />
        </svg>
    );
}

/**
 * Shared 100% offline visual background renderer for both the public Hero Slider
 * and Admin Portal Manager previews & template gallery.
 */
export function HeroSlideVisualBackground({
    themePreset,
    imageUrl,
    kenBurns = false,
    compact = false,
}: HeroSlideVisualBackgroundProps) {
    const theme = resolveHeroSlideTheme(themePreset);

    if (imageUrl) {
        return (
            <>
                <img
                    src={imageUrl}
                    alt=""
                    className={`h-full w-full object-cover ${kenBurns ? 'spmb-ken-burns' : ''}`}
                />
                <div className={`absolute inset-0 bg-gradient-to-r ${theme.scrim}`} />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b1322]/75 via-transparent to-black/20" />
            </>
        );
    }

    return (
        <>
            <div className={`absolute inset-0 bg-gradient-to-br ${theme.gradient}`} />
            <div className="spmb-hero-grid-pattern absolute inset-0 opacity-60" />
            <div
                className={`absolute rounded-full blur-3xl ${theme.orbA} ${
                    compact ? '-top-10 -left-8 h-36 w-36' : '-top-24 -left-16 h-[380px] w-[380px]'
                }`}
            />
            <div
                className={`absolute rounded-full blur-3xl ${theme.orbB} ${
                    compact ? 'right-[-8%] bottom-[-16%] h-40 w-40' : 'right-[-6%] bottom-[-18%] h-[420px] w-[420px]'
                }`}
            />
            <SlidePatternSvg pattern={theme.pattern} />
        </>
    );
}
