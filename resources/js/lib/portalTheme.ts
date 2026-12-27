import type { CSSProperties } from 'react';
import type { PortalTypographyData } from '../types/spmb';

export const PORTAL_FONT_OPTIONS = [
    { value: 'open-sans', label: 'Open Sans (Bawaan & Seimbang)' },
    { value: 'plus-jakarta-sans', label: 'Plus Jakarta Sans (Modern Geometric)' },
    { value: 'poppins', label: 'Poppins (Ramah Portal Sekolah)' },
    { value: 'inter', label: 'Inter (Bersih & Minimalis)' },
    { value: 'montserrat', label: 'Montserrat (Tegas & Modern)' },
    { value: 'nunito', label: 'Nunito (Bulat & Nyaman Dibaca)' },
    { value: 'roboto', label: 'Roboto (Netral & Standar)' },
    { value: 'merriweather', label: 'Merriweather (Serif Resmi & Elegan)' },
    { value: 'editorial-serif', label: 'Editorial Serif (Klasik Sistem)' },
];

export const PORTAL_HEADING_FONT_OPTIONS = [{ value: 'same', label: 'Sama dengan Font Isi' }, ...PORTAL_FONT_OPTIONS];

export const PORTAL_BODY_SIZE_OPTIONS = [
    { value: '13', label: '13 px (Ringkas)' },
    { value: '14', label: '14 px (Standar)' },
    { value: '15', label: '15 px (Nyaman)' },
    { value: '16', label: '16 px (Besar)' },
    { value: '17', label: '17 px (Ekstra Besar)' },
    { value: '18', label: '18 px (Maksimal)' },
];

export const PORTAL_HEADING_SCALE_OPTIONS = [
    { value: '88', label: '88% (Ringkas)' },
    { value: '95', label: '95% (Agak Kecil)' },
    { value: '100', label: '100% (Standar)' },
    { value: '108', label: '108% (Tegas)' },
    { value: '115', label: '115% (Besar)' },
    { value: '122', label: '122% (Ekstra Besar)' },
];

export const PORTAL_HEADING_WEIGHT_OPTIONS = [
    { value: '600', label: 'Semi-Bold (600)' },
    { value: '700', label: 'Bold (700)' },
    { value: '800', label: 'Extra-Bold (800)' },
];

export const PORTAL_LINE_HEIGHT_OPTIONS = [
    { value: 'compact', label: 'Rapat (1.42)' },
    { value: 'normal', label: 'Seimbang (1.55)' },
    { value: 'relaxed', label: 'Lega (1.70)' },
];

export const PORTAL_LETTER_SPACING_OPTIONS = [
    { value: 'tight', label: 'Rapat Modern (-0.025em)' },
    { value: 'normal', label: 'Normal (0)' },
    { value: 'wide', label: 'Sedikit Renggang (+0.02em)' },
];

export const PORTAL_FONT_SCALE_OPTIONS = [
    { value: 'compact', label: 'Ringkas (93%)' },
    { value: 'normal', label: 'Standar (100%)' },
    { value: 'comfortable', label: 'Nyaman (106%)' },
    { value: 'large', label: 'Besar (112%)' },
];

export interface PortalFontPreset {
    id: string;
    label: string;
    description: string;
    body_font_family: string;
    heading_font_family: string;
    body_font_size_px: number;
    heading_scale_percent: number;
    heading_weight: number;
    line_height: string;
    heading_letter_spacing: string;
}

export const PORTAL_FONT_PRESETS: PortalFontPreset[] = [
    {
        id: 'modern-school',
        label: 'Modern Sekolah',
        description: 'Montserrat + Plus Jakarta Sans',
        body_font_family: 'plus-jakarta-sans',
        heading_font_family: 'montserrat',
        body_font_size_px: 14,
        heading_scale_percent: 108,
        heading_weight: 800,
        line_height: 'normal',
        heading_letter_spacing: 'tight',
    },
    {
        id: 'friendly-edu',
        label: 'Ramah Pendidikan',
        description: 'Poppins + Nunito',
        body_font_family: 'nunito',
        heading_font_family: 'poppins',
        body_font_size_px: 15,
        heading_scale_percent: 100,
        heading_weight: 700,
        line_height: 'relaxed',
        heading_letter_spacing: 'normal',
    },
    {
        id: 'official-classic',
        label: 'Resmi & Klasik',
        description: 'Merriweather + Open Sans',
        body_font_family: 'open-sans',
        heading_font_family: 'merriweather',
        body_font_size_px: 14,
        heading_scale_percent: 95,
        heading_weight: 700,
        line_height: 'relaxed',
        heading_letter_spacing: 'normal',
    },
    {
        id: 'clean-minimal',
        label: 'Minimalis Tajam',
        description: 'Inter + Roboto',
        body_font_family: 'roboto',
        heading_font_family: 'inter',
        body_font_size_px: 14,
        heading_scale_percent: 100,
        heading_weight: 700,
        line_height: 'normal',
        heading_letter_spacing: 'tight',
    },
];

export function resolvePortalFontStack(family: string | null | undefined): string {
    switch (family) {
        case 'plus-jakarta-sans':
            return "'Plus Jakarta Sans', 'Open Sans', ui-sans-serif, system-ui, sans-serif";
        case 'poppins':
            return "'Poppins', 'Open Sans', ui-sans-serif, system-ui, sans-serif";
        case 'inter':
            return "'Inter', 'Open Sans', ui-sans-serif, system-ui, sans-serif";
        case 'montserrat':
            return "'Montserrat', 'Open Sans', ui-sans-serif, system-ui, sans-serif";
        case 'nunito':
            return "'Nunito', 'Open Sans', ui-sans-serif, system-ui, sans-serif";
        case 'roboto':
            return "'Roboto', 'Open Sans', ui-sans-serif, system-ui, sans-serif";
        case 'merriweather':
            return "'Merriweather', Georgia, Cambria, serif";
        case 'editorial-serif':
            return "Georgia, 'Cambria', 'Times New Roman', serif";
        case 'custom-body':
            return "'SpmbCustomBody', 'Open Sans', ui-sans-serif, system-ui, sans-serif";
        case 'custom-heading':
            return "'SpmbCustomHeading', 'Open Sans', ui-sans-serif, system-ui, sans-serif";
        default:
            return "'Open Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
    }
}

export function getPortalTypographyStyle(
    fontFamilyOrTypo: string | PortalTypographyData | null | undefined,
    fontScale?: string | null,
): CSSProperties {
    if (fontFamilyOrTypo && typeof fontFamilyOrTypo === 'object') {
        const t = fontFamilyOrTypo;
        const bodyStack = resolvePortalFontStack(t.body_font_family);
        const headingStack =
            t.heading_font_family && t.heading_font_family !== 'same'
                ? resolvePortalFontStack(t.heading_font_family)
                : bodyStack;
        const bodyPx = Math.min(18, Math.max(13, Number(t.body_font_size_px) || 14));
        const bodyScale = (bodyPx / 14).toFixed(3);
        const headingScale = (Math.min(125, Math.max(85, Number(t.heading_scale_percent) || 100)) / 100).toFixed(3);
        const lineHeightVal = t.line_height === 'compact' ? '1.42' : t.line_height === 'relaxed' ? '1.7' : '1.55';
        const trackingVal =
            t.heading_letter_spacing === 'wide' ? '0.02em' : t.heading_letter_spacing === 'normal' ? '0em' : '-0.025em';
        const weightVal = [600, 700, 800].includes(Number(t.heading_weight)) ? String(t.heading_weight) : '800';

        return {
            fontFamily: bodyStack,
            fontSize: `${bodyPx}px`,
            lineHeight: lineHeightVal,
            ['--portal-font-family' as string]: bodyStack,
            ['--portal-body-font' as string]: bodyStack,
            ['--portal-heading-font' as string]: headingStack,
            ['--portal-body-size' as string]: `${bodyPx}px`,
            ['--portal-scale' as string]: bodyScale,
            ['--portal-heading-scale' as string]: headingScale,
            ['--portal-heading-weight' as string]: weightVal,
            ['--portal-line-height' as string]: lineHeightVal,
            ['--portal-heading-tracking' as string]: trackingVal,
        };
    }

    const legacyStack = resolvePortalFontStack(fontFamilyOrTypo);
    const scaleNum =
        fontScale === 'compact' ? 0.93 : fontScale === 'comfortable' ? 1.06 : fontScale === 'large' ? 1.12 : 1;
    const bodyPx = Math.round(14 * scaleNum);
    return {
        fontFamily: legacyStack,
        fontSize: `${bodyPx}px`,
        ['--portal-font-family' as string]: legacyStack,
        ['--portal-body-font' as string]: legacyStack,
        ['--portal-heading-font' as string]: legacyStack,
        ['--portal-body-size' as string]: `${bodyPx}px`,
        ['--portal-scale' as string]: String(scaleNum),
        ['--portal-heading-scale' as string]: String(scaleNum),
        ['--portal-heading-weight' as string]: '800',
        ['--portal-line-height' as string]: '1.55',
        ['--portal-heading-tracking' as string]: '-0.02em',
    };
}

export function isSafeLocalFontUrl(url: string | null | undefined): string | null {
    if (!url) return null;
    const trimmed = url.trim();
    if (trimmed.startsWith('/branding/portal-font/')) {
        return trimmed;
    }
    return null;
}
