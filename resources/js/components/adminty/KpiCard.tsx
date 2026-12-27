import { Clock } from 'lucide-react';

export type KpiVariant = 'yellow' | 'green' | 'pink' | 'teal';

interface KpiCardProps {
    value: string | number;
    label: string;
    footerText: string;
    variant: KpiVariant;
    bars?: [number, number, number, number, number];
}

const GRADIENT_MAP: Record<KpiVariant, string> = {
    yellow: 'bg-gradient-to-r from-[#fe9365] to-[#feb798]',
    green: 'bg-gradient-to-r from-[#0ac282] to-[#0df3a3]',
    pink: 'bg-gradient-to-r from-[#fe5d70] to-[#fe909d]',
    teal: 'bg-gradient-to-r from-[#01a9ac] to-[#01dbdf]',
};

export function KpiCard({ value, label, footerText, variant, bars = [40, 75, 55, 90, 68] }: KpiCardProps) {
    return (
        <div
            className={`overflow-hidden rounded-[5px] text-white transition-shadow duration-300 ease-in-out ${GRADIENT_MAP[variant]}`}
            style={{ boxShadow: 'var(--shadow-card)' }}
        >
            <div className="flex items-end justify-between p-5">
                <div>
                    <h4 className="mb-2 text-[24px] leading-[1.2] font-medium text-white">{value}</h4>
                    <h6 className="m-0 text-[14px] leading-[1.2] font-medium text-white/95">{label}</h6>
                </div>

                {/* Adminty signature 5-bar pure white mini sparkline with smooth rise animation */}
                <svg width="54" height="38" viewBox="0 0 54 38" fill="none" aria-hidden="true" className="shrink-0">
                    {bars.map((pct, idx) => {
                        const clamped = Math.max(18, Math.min(100, pct));
                        const height = Math.round((clamped / 100) * 34);
                        const y = 36 - height;
                        return (
                            <rect
                                key={idx}
                                x={idx * 11 + 1}
                                y={y}
                                width="6"
                                height={height}
                                rx="1"
                                fill="#FFFFFF"
                                fillOpacity="0.92"
                                className="spmb-kpi-bar"
                                style={{ animationDelay: `${idx * 65}ms` }}
                            />
                        );
                    })}
                </svg>
            </div>

            <div className="flex items-center gap-2 border-t border-white/90 px-5 py-3 text-[13px] font-normal text-white">
                <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                <span className="truncate">{footerText}</span>
            </div>
        </div>
    );
}
