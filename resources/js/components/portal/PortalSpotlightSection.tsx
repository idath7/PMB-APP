import { CalendarRange, ClipboardList } from 'lucide-react';
import type { PortalSpotlightData } from '../../types/spmb';

interface PortalSpotlightSectionProps {
    data: PortalSpotlightData;
}

const MARKER_STYLES: Record<string, { dot: string; stem: string; ring: string }> = {
    emerald: { dot: 'bg-[#0ac282]', stem: 'bg-[#0ac282]/35', ring: 'ring-[#0ac282]/20' },
    amber: { dot: 'bg-[#fe9365]', stem: 'bg-[#fe9365]/35', ring: 'ring-[#fe9365]/20' },
    teal: { dot: 'bg-[#01a9ac]', stem: 'bg-[#01a9ac]/35', ring: 'ring-[#01a9ac]/20' },
    orange: { dot: 'bg-[#fe9365]', stem: 'bg-[#fe9365]/35', ring: 'ring-[#fe9365]/20' },
    slate: { dot: 'bg-[#94a3b8]', stem: 'bg-[#94a3b8]/35', ring: 'ring-[#94a3b8]/20' },
};

const BADGE_STYLES: Record<string, string> = {
    pink: 'bg-[#fe5d70]/12 text-[#d6334a] dark:bg-[#fe5d70]/20 dark:text-[#ff9aa6]',
    orange: 'bg-[#fe9365]/15 text-[#c85622] dark:bg-[#fe9365]/20 dark:text-[#feb798]',
    emerald: 'bg-[#0ac282]/14 text-[#06885a] dark:bg-[#0ac282]/20 dark:text-[#5ef2ba]',
    teal: 'bg-[#01a9ac]/14 text-[#017577] dark:bg-[#01a9ac]/22 dark:text-[#66eef0]',
    amber: 'bg-[#fe9365]/15 text-[#c85622] dark:bg-[#fe9365]/20 dark:text-[#feb798]',
    slate: 'bg-[var(--surface-canvas)] text-[var(--text-muted)] border border-[var(--border-default)]',
};

/**
 * Dual Spotlight Info Section (Alur Pendaftaran + Materi Observasi & Periode Pendaftaran)
 * Harmonized 100% with the portal's Teal / Emerald / Navy palette and Light/Dark surface tokens.
 */
export function PortalSpotlightSection({ data }: PortalSpotlightSectionProps) {
    if (!data.enabled) return null;

    const hasFlow = data.flow_steps.length > 0 || data.notes_items.length > 0;
    const hasPeriods = data.periods.length > 0;
    if (!hasFlow && !hasPeriods) return null;

    return (
        <section id="alur-periode" className="scroll-mt-28 space-y-6">
            {/* Consistent Portal Section Header */}
            <div>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#01a9ac] uppercase">
                    <ClipboardList className="h-3.5 w-3.5" />
                    <span>Ringkasan Alur & Periode</span>
                </span>
                <h2 className="portal-heading-lg mt-1 mb-0 font-extrabold tracking-tight text-[var(--text-heading)]">
                    {data.flow_title} & {data.periods_title}
                </h2>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12 lg:gap-6">
                {/* LEFT: Portal Navy–Teal Gradient Card (matches Hero & Closing CTA) */}
                {hasFlow && (
                    <div
                        className={`relative flex flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-[#16253b] via-[#134e5e] to-[#018a8d] p-6 text-white shadow-lg sm:p-7 ${
                            hasPeriods ? 'lg:col-span-6' : 'lg:col-span-12'
                        }`}
                    >
                        <div className="spmb-hero-grid-pattern pointer-events-none absolute inset-0 opacity-45" />

                        <div className="relative z-10 flex flex-1 flex-col">
                            <div className="flex items-center gap-3 border-b border-white/15 pb-4">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[#0df3a3] backdrop-blur-sm">
                                    <ClipboardList className="h-5 w-5" />
                                </span>
                                <h3 className="m-0 text-[18px] font-extrabold tracking-tight text-white sm:text-[19px]">
                                    {data.flow_title}
                                </h3>
                            </div>

                            {/* Numbered Vertical Steps */}
                            {data.flow_steps.length > 0 && (
                                <div className="mt-6 space-y-0">
                                    {data.flow_steps.map((step, idx) => {
                                        const isLast = idx === data.flow_steps.length - 1;
                                        return (
                                            <div key={`${step}-${idx}`}>
                                                <div className="flex items-center gap-3.5">
                                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0ac282] to-[#01a9ac] text-[15px] font-extrabold text-white shadow-md ring-2 ring-white/30">
                                                        {String(idx + 1).padStart(2, '0')}
                                                    </div>
                                                    <div className="flex-1 rounded-xl border border-white/18 bg-white/12 px-4 py-3 text-[14px] font-bold text-white backdrop-blur-sm sm:px-5 sm:text-[14.5px]">
                                                        {step}
                                                    </div>
                                                </div>
                                                {!isLast && (
                                                    <div className="flex w-11 justify-center py-1">
                                                        <span className="block h-5 w-[2px] rounded-full bg-[#0df3a3]/55" />
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Inset Observation / Notes Glass Box */}
                            {data.notes_items.length > 0 && (
                                <div className="mt-auto pt-6">
                                    <div className="rounded-xl border border-white/18 bg-black/22 p-4 backdrop-blur-sm sm:p-5">
                                        <h4 className="m-0 mb-2.5 text-[14px] font-extrabold text-[#0df3a3]">
                                            {data.notes_title}
                                        </h4>
                                        <ul className="m-0 list-none space-y-2 p-0 text-[13.5px] font-medium text-white/90">
                                            {data.notes_items.map((note, idx) => (
                                                <li key={`${note}-${idx}`} className="flex items-start gap-2.5">
                                                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#0df3a3]" />
                                                    <span>{note}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* RIGHT: Clean Surface Card matching Portal Schedule/FAQ/Major Cards */}
                {hasPeriods && (
                    <div
                        className={`relative flex flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-6 sm:p-7 ${
                            hasFlow ? 'lg:col-span-6' : 'lg:col-span-12'
                        }`}
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        {/* Consistent Portal Top Accent Strip */}
                        <div className="absolute top-0 right-0 left-0 h-1 bg-gradient-to-r from-[#01a9ac] to-[#0ac282]" />

                        <div className="flex items-center gap-3 border-b border-[var(--border-default)] pb-4">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#01a9ac]/12 text-[#01a9ac]">
                                <CalendarRange className="h-5 w-5" />
                            </span>
                            <h3 className="m-0 text-[18px] font-extrabold tracking-tight text-[var(--text-heading)] sm:text-[19px]">
                                {data.periods_title}
                            </h3>
                        </div>

                        <div className="mt-6 flex flex-1 flex-col justify-center space-y-5">
                            {data.periods.map((period, idx) => {
                                const marker = MARKER_STYLES[period.marker_color || 'emerald'] ?? MARKER_STYLES.emerald;
                                const badgeClass = BADGE_STYLES[period.badge_tone || 'pink'] ?? BADGE_STYLES.pink;
                                const isLast = idx === data.periods.length - 1;
                                return (
                                    <div key={`${period.title}-${idx}`} className="flex items-stretch gap-4">
                                        {/* Marker Dot & Vertical Stem */}
                                        <div className="flex w-4 shrink-0 flex-col items-center pt-2">
                                            <span
                                                className={`h-3.5 w-3.5 shrink-0 rounded-full ring-4 ${marker.dot} ${marker.ring}`}
                                            />
                                            {!isLast && (
                                                <span className={`mt-2 w-[2px] flex-1 rounded-full ${marker.stem}`} />
                                            )}
                                        </div>

                                        {/* Period Card Row */}
                                        <div className="min-w-0 flex-1 rounded-xl border border-[var(--border-default)]/75 bg-[var(--surface-canvas)] p-4 transition-colors hover:border-[#01a9ac]/45">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="text-[15.5px] font-extrabold text-[var(--text-heading)]">
                                                    {period.title}
                                                </div>
                                                {period.badge_text && (
                                                    <span
                                                        className={`inline-block rounded-full px-3 py-0.5 text-[11.5px] font-bold ${badgeClass}`}
                                                    >
                                                        {period.badge_text}
                                                    </span>
                                                )}
                                            </div>
                                            {period.date_range && (
                                                <div className="mt-1 text-[13.5px] font-medium text-[var(--text-muted)]">
                                                    {period.date_range}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
