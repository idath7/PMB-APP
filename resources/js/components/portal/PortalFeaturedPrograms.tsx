import { Star } from 'lucide-react';
import type { PortalFeaturedProgramsData } from '../../types/spmb';

interface PortalFeaturedProgramsProps {
    data: PortalFeaturedProgramsData;
}

/**
 * Numbered "Program Unggulan" card harmonized 100% with the portal's Teal / Emerald design system.
 */
export function PortalFeaturedPrograms({ data }: PortalFeaturedProgramsProps) {
    if (!data.enabled || data.items.length === 0) return null;

    return (
        <section id="program-unggulan" className="scroll-mt-28 space-y-6">
            <div>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#0ac282] uppercase">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span>Pembinaan & Karakter</span>
                </span>
                <h2 className="portal-heading-lg mt-1 mb-0 font-extrabold tracking-tight text-[var(--text-heading)]">
                    {data.title}
                </h2>
                {data.subtitle && <p className="mt-1 mb-0 text-[13.5px] text-[var(--text-muted)]">{data.subtitle}</p>}
            </div>

            <div
                className="relative overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-5 sm:p-7"
                style={{ boxShadow: 'var(--shadow-card)' }}
            >
                <div className="absolute top-0 right-0 left-0 h-1 bg-gradient-to-r from-[#0ac282] to-[#01a9ac]" />

                <ol className="m-0 grid list-none grid-cols-1 gap-3.5 p-0 md:grid-cols-2 md:gap-4">
                    {data.items.map((item, idx) => (
                        <li
                            key={`${item.title}-${idx}`}
                            className="group flex items-center gap-4 rounded-xl border border-[var(--border-default)]/75 bg-[var(--surface-canvas)] p-4 transition-all duration-200 hover:border-[#01a9ac]/50 hover:shadow-xs"
                        >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#01a9ac]/15 to-[#0ac282]/15 text-[14.5px] font-extrabold text-[#018a8d] transition-colors group-hover:from-[#01a9ac] group-hover:to-[#0ac282] group-hover:text-white dark:text-[#0df3a3]">
                                {idx + 1}
                            </span>
                            <div className="min-w-0">
                                <div className="text-[14.5px] font-bold text-[var(--text-heading)] sm:text-[15px]">
                                    {item.title}
                                </div>
                                {item.description && (
                                    <p className="mt-0.5 mb-0 text-[12.5px] text-[var(--text-muted)]">
                                        {item.description}
                                    </p>
                                )}
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}
