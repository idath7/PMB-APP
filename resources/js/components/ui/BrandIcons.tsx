import { Globe } from 'lucide-react';

interface IconProps {
    className?: string;
}

/**
 * Pure local vector brand icons (100% offline, zero CDN, zero emoji).
 */
export function WhatsAppIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.86 9.86 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.17h-.01a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.18 8.18 0 0 1-1.26-4.4c0-4.54 3.7-8.24 8.24-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.25-8.23 8.25Zm4.52-6.17c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.15.17-.25.25-.41.08-.17.04-.31-.02-.44-.06-.12-.56-1.35-.77-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07s.89 2.4 1.01 2.57c.13.16 1.75 2.67 4.24 3.74.59.26 1.06.41 1.42.52.6.19 1.14.16 1.57.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.15-1.18-.07-.11-.23-.17-.48-.29Z" />
        </svg>
    );
}

export function InstagramIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7.75 2h8.5A5.76 5.76 0 0 1 22 7.75v8.5A5.76 5.76 0 0 1 16.25 22h-8.5A5.76 5.76 0 0 1 2 16.25v-8.5A5.76 5.76 0 0 1 7.75 2Zm-.2 2A3.55 3.55 0 0 0 4 7.55v8.9A3.55 3.55 0 0 0 7.55 20h8.9A3.55 3.55 0 0 0 20 16.45v-8.9A3.55 3.55 0 0 0 16.45 4h-8.9Zm9.7 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
        </svg>
    );
}

export function FacebookIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M13.5 22v-8.25h2.77l.42-3.22H13.5V8.48c0-.93.26-1.56 1.59-1.56h1.7V4.03a22.5 22.5 0 0 0-2.48-.13c-2.45 0-4.13 1.5-4.13 4.24v2.39H7.4v3.22h2.78V22h3.32Z" />
        </svg>
    );
}

export function YouTubeIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M21.58 7.19a2.5 2.5 0 0 0-1.76-1.77C18.25 5 12 5 12 5s-6.25 0-7.82.42a2.5 2.5 0 0 0-1.76 1.77C2 8.76 2 12 2 12s0 3.24.42 4.81a2.5 2.5 0 0 0 1.76 1.77C5.75 19 12 19 12 19s6.25 0 7.82-.42a2.5 2.5 0 0 0 1.76-1.77C22 15.24 22 12 22 12s0-3.24-.42-4.81ZM10 15.1V8.9L15.2 12 10 15.1Z" />
        </svg>
    );
}

export function TikTokIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .52.04.76.12V9.78a5.65 5.65 0 0 0-.76-.05A5.68 5.68 0 1 0 15.54 15.4V9.04a7.34 7.34 0 0 0 4.3 1.38V7.34a4.28 4.28 0 0 1-3.24-1.52Z" />
        </svg>
    );
}

export function XSocialIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64Z" />
        </svg>
    );
}

export function SocialPlatformIcon({ platform, className = 'h-3.5 w-3.5' }: { platform: string; className?: string }) {
    switch (platform) {
        case 'instagram':
            return <InstagramIcon className={className} />;
        case 'facebook':
            return <FacebookIcon className={className} />;
        case 'youtube':
            return <YouTubeIcon className={className} />;
        case 'tiktok':
            return <TikTokIcon className={className} />;
        case 'x':
            return <XSocialIcon className={className} />;
        default:
            return <Globe className={className} />;
    }
}

export function normalizeWhatsAppNumber(raw: string | null | undefined): string {
    if (!raw) return '';
    const digits = raw.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    if (digits.startsWith('8')) return `62${digits}`;
    return digits;
}

export function buildWhatsAppUrl(phone: string | null | undefined, message?: string | null): string | null {
    const clean = normalizeWhatsAppNumber(phone);
    if (!clean || clean.length < 8) return null;
    if (message && message.trim()) {
        return `https://wa.me/${clean}?text=${encodeURIComponent(message.trim())}`;
    }
    return `https://wa.me/${clean}`;
}
