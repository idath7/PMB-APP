import { Award, Calendar, CheckCircle2, ClipboardCheck, FileCheck2, UserPlus } from 'lucide-react';
import type { PortalTimelineItem } from '../../types/spmb';

interface PortalTimelineProps {
    title: string;
    items: PortalTimelineItem[];
    announcementEnabled?: boolean;
}

interface TimelineAccent {
    badgeGradient: string;
    ringClass: string;
    topBarClass: string;
    labelClass: string;
    cardHoverClass: string;
    shadowClass: string;
    mobileCardBorder: string;
}

const TIMELINE_ACCENTS: TimelineAccent[] = [
    {
        badgeGradient: 'bg-gradient-to-br from-[#01a9ac] to-[#0ac282]',
        ringClass: 'ring-[#01a9ac]/20 dark:ring-[#01a9ac]/30',
        topBarClass: 'from-[#01a9ac] to-[#0ac282]',
        labelClass: 'text-[#008285] dark:text-[#2fd8db]',
        cardHoverClass: 'hover:border-[#01a9ac]/50',
        shadowClass: 'shadow-[#01a9ac]/30',
        mobileCardBorder: 'border-[#01a9ac]/25 dark:border-[#01a9ac]/35',
    },
    {
        badgeGradient: 'bg-gradient-to-br from-[#0ac282] to-[#09a370]',
        ringClass: 'ring-[#0ac282]/20 dark:ring-[#0ac282]/30',
        topBarClass: 'from-[#0ac282] to-[#26d99a]',
        labelClass: 'text-[#088a5d] dark:text-[#3ce3a7]',
        cardHoverClass: 'hover:border-[#0ac282]/50',
        shadowClass: 'shadow-[#0ac282]/30',
        mobileCardBorder: 'border-[#0ac282]/25 dark:border-[#0ac282]/35',
    },
    {
        badgeGradient: 'bg-gradient-to-br from-[#fe9365] to-[#f4723d]',
        ringClass: 'ring-[#fe9365]/22 dark:ring-[#fe9365]/32',
        topBarClass: 'from-[#fe9365] to-[#feb798]',
        labelClass: 'text-[#c85620] dark:text-[#ffb08d]',
        cardHoverClass: 'hover:border-[#fe9365]/55',
        shadowClass: 'shadow-[#fe9365]/30',
        mobileCardBorder: 'border-[#fe9365]/25 dark:border-[#fe9365]/35',
    },
    {
        badgeGradient: 'bg-gradient-to-br from-[#0ea5e9] to-[#2dcee3]',
        ringClass: 'ring-[#2dcee3]/22 dark:ring-[#2dcee3]/32',
        topBarClass: 'from-[#0ea5e9] to-[#2dcee3]',
        labelClass: 'text-[#0369a1] dark:text-[#5ad7f5]',
        cardHoverClass: 'hover:border-[#2dcee3]/55',
        shadowClass: 'shadow-[#0ea5e9]/30',
        mobileCardBorder: 'border-[#2dcee3]/25 dark:border-[#2dcee3]/35',
    },
    {
        badgeGradient: 'bg-gradient-to-br from-[#fe5d70] to-[#f43f5e]',
        ringClass: 'ring-[#fe5d70]/22 dark:ring-[#fe5d70]/32',
        topBarClass: 'from-[#fe5d70] to-[#fe909d]',
        labelClass: 'text-[#c82d43] dark:text-[#ff8a98]',
        cardHoverClass: 'hover:border-[#fe5d70]/55',
        shadowClass: 'shadow-[#fe5d70]/30',
        mobileCardBorder: 'border-[#fe5d70]/25 dark:border-[#fe5d70]/35',
    },
];

function renderTimelineIcon(icon: string | null | undefined, className = 'h-[18px] w-[18px]') {
    switch (icon) {
        case 'user-plus':
            return <UserPlus className={className} strokeWidth={2.1} />;
        case 'file-check':
            return <FileCheck2 className={className} strokeWidth={2.1} />;
        case 'clipboard-check':
            return <ClipboardCheck className={className} strokeWidth={2.1} />;
        case 'award':
            return <Award className={className} strokeWidth={2.1} />;
        case 'check-circle':
            return <CheckCircle2 className={className} strokeWidth={2.1} />;
        default:
            return <Calendar className={className} strokeWidth={2.1} />;
    }
}

function isAnnouncementTimelineItem(item: PortalTimelineItem): boolean {
    const titleLower = item.title.toLowerCase();
    const descLower = item.description.toLowerCase();
    return (
        titleLower.includes('pengumuman') ||
        titleLower.includes('hasil seleksi') ||
        descLower.includes('cek pengumuman') ||
        descLower.includes('/cek-status')
    );
}

/**
 * Modern colorful execution timeline:
 * - Desktop (lg+): Balanced horizontal grid with gradient rail & colorful vector icon nodes
 * - Tablet & Mobile (360px+): Crisp vertical left-rail layout with zero horizontal overflow
 */
export function PortalTimeline({ title, items, announcementEnabled = true }: PortalTimelineProps) {
    const filteredItems = announcementEnabled ? items : items.filter((item) => !isAnnouncementTimelineItem(item));
    const displayItems =
        !announcementEnabled && filteredItems.some((i) => /^tahap\s+\d+$/i.test(i.date_label.trim()))
            ? (() => {
                  let stage = 1;
                  return filteredItems.map((i) =>
                      /^tahap\s+\d+$/i.test(i.date_label.trim()) ? { ...i, date_label: `Tahap ${stage++}` } : i,
                  );
              })()
            : filteredItems;
    if (displayItems.length === 0) return null;

    const desktopGridClass =
        displayItems.length === 1
            ? 'lg:grid-cols-1'
            : displayItems.length === 2
              ? 'lg:grid-cols-2'
              : displayItems.length === 3
                ? 'lg:grid-cols-3'
                : displayItems.length === 4
                  ? 'lg:grid-cols-4'
                  : 'lg:grid-cols-5';

    const showSingleRail = displayItems.length > 1 && displayItems.length <= 5;

    return (
        <section id="linimasa" className="scroll-mt-28 space-y-6">
            <div>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#01a9ac] uppercase">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>Linimasa SPMB</span>
                </span>
                <h2 className="portal-heading-lg mt-1 mb-0 font-extrabold tracking-tight text-[var(--text-heading)]">
                    {title || 'Linimasa Pelaksanaan SPMB'}
                </h2>
            </div>

            {/* Desktop Horizontal Timeline (lg+) */}
            <div className="hidden lg:block">
                <div
                    className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-6 xl:p-7"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className={`relative grid gap-5 ${desktopGridClass}`}>
                        {showSingleRail && (
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute top-[21px] right-10 left-10 h-[3px] rounded-full bg-gradient-to-r from-[#01a9ac] via-[#fe9365] to-[#fe5d70] opacity-35 dark:opacity-50"
                            />
                        )}

                        {displayItems.map((item, idx) => {
                            const accent = TIMELINE_ACCENTS[idx % TIMELINE_ACCENTS.length];
                            return (
                                <div key={`${item.title}-${idx}`} className="group relative flex flex-col">
                                    {/* Colorful Vector Node */}
                                    <div className="relative z-10 mb-4 flex items-center">
                                        <span
                                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-md ring-4 transition-transform duration-300 group-hover:scale-105 ${accent.badgeGradient} ${accent.ringClass} ${accent.shadowClass}`}
                                        >
                                            {renderTimelineIcon(item.icon)}
                                        </span>
                                    </div>

                                    {/* Content Card */}
                                    <div
                                        className={`relative flex flex-1 flex-col overflow-hidden rounded-xl border border-[var(--border-default)]/70 bg-[var(--surface-canvas)]/75 p-4 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:bg-[var(--surface-card)] group-hover:shadow-sm ${accent.cardHoverClass}`}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${accent.topBarClass}`}
                                        />
                                        {item.date_label && (
                                            <div
                                                className={`mt-0.5 text-[11.5px] font-bold tracking-wide uppercase ${accent.labelClass}`}
                                            >
                                                {item.date_label}
                                            </div>
                                        )}
                                        <h3 className="mt-1 mb-1.5 text-[14.5px] leading-snug font-bold text-[var(--text-heading)] break-words">
                                            {item.title}
                                        </h3>
                                        {item.description && (
                                            <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-muted)] break-words">
                                                {item.description}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Mobile & Tablet Left-Rail Vertical Timeline (< lg) */}
            <div
                className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-4 sm:p-6 lg:hidden"
                style={{ boxShadow: 'var(--shadow-card)' }}
            >
                <div className="relative space-y-4 pl-12">
                    {displayItems.length > 1 && (
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute top-4 bottom-4 left-[17px] w-[2px] rounded-full bg-gradient-to-b from-[#01a9ac] via-[#fe9365] to-[#fe5d70] opacity-45"
                        />
                    )}

                    {displayItems.map((item, idx) => {
                        const accent = TIMELINE_ACCENTS[idx % TIMELINE_ACCENTS.length];
                        return (
                            <div key={`${item.title}-${idx}`} className="relative">
                                <span
                                    className={`absolute top-1.5 -left-12 z-10 flex h-9 w-9 items-center justify-center rounded-full text-white shadow-sm ring-4 ${accent.badgeGradient} ${accent.ringClass} ${accent.shadowClass}`}
                                >
                                    {renderTimelineIcon(item.icon, 'h-4 w-4')}
                                </span>

                                <div
                                    className={`relative overflow-hidden rounded-xl border bg-[var(--surface-canvas)]/75 p-3.5 sm:p-4 ${accent.mobileCardBorder}`}
                                >
                                    <span
                                        aria-hidden="true"
                                        className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${accent.topBarClass}`}
                                    />
                                    {item.date_label && (
                                        <span
                                            className={`block text-[11px] font-bold tracking-wide uppercase ${accent.labelClass}`}
                                        >
                                            {item.date_label}
                                        </span>
                                    )}
                                    <h3 className="mt-1 mb-1 text-[14px] font-bold text-[var(--text-heading)] break-words">
                                        {item.title}
                                    </h3>
                                    {item.description && (
                                        <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-muted)] break-words">
                                            {item.description}
                                        </p>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
