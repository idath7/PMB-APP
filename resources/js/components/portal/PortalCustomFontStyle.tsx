import { isSafeLocalFontUrl } from '../../lib/portalTheme';
import type { PortalTypographyData } from '../../types/spmb';

/**
 * Injects strictly local @font-face declarations when the school has uploaded custom .woff2/.ttf/.otf fonts.
 * Never loads external URLs or CDNs.
 */
export function PortalCustomFontStyle({ typography }: { typography?: PortalTypographyData | null }) {
    if (!typography) return null;

    const rules: string[] = [];
    const bodyUrl = isSafeLocalFontUrl(typography.custom_body_font_url);
    if (bodyUrl) {
        rules.push(
            `@font-face { font-family: 'SpmbCustomBody'; src: url('${bodyUrl}'); font-weight: 100 900; font-style: normal; font-display: swap; }`,
        );
    }

    const headingUrl = isSafeLocalFontUrl(typography.custom_heading_font_url);
    if (headingUrl) {
        rules.push(
            `@font-face { font-family: 'SpmbCustomHeading'; src: url('${headingUrl}'); font-weight: 100 900; font-style: normal; font-display: swap; }`,
        );
    }

    if (rules.length === 0) return null;

    return <style>{rules.join('\n')}</style>;
}
