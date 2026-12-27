import { Maximize2, Minimize2, Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

interface AdmintyCardProps {
    title?: string;
    subtitle?: string;
    headerExtra?: ReactNode;
    footer?: ReactNode;
    children: ReactNode;
    noPadding?: boolean;
    collapsible?: boolean;
    expandable?: boolean;
    topBorder?: 'primary' | 'warning' | 'success' | 'danger' | 'info' | 'none';
    className?: string;
}

const TOP_BORDER_CLASS: Record<NonNullable<AdmintyCardProps['topBorder']>, string> = {
    primary: 'border-t-4 border-t-[#01a9ac]',
    warning: 'border-t-4 border-t-[#fe9365]',
    success: 'border-t-4 border-t-[#0ac282]',
    danger: 'border-t-4 border-t-[#fe5d70]',
    info: 'border-t-4 border-t-[#2dcee3]',
    none: '',
};

export function AdmintyCard({
    title,
    subtitle,
    headerExtra,
    footer,
    children,
    noPadding = false,
    collapsible = true,
    expandable = false,
    topBorder = 'none',
    className = '',
}: AdmintyCardProps) {
    const [minimized, setMinimized] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);

    return (
        <div
            className={`rounded-[5px] bg-[var(--surface-card)] text-[var(--text-primary)] transition-shadow duration-300 ease-in-out ${TOP_BORDER_CLASS[topBorder]} ${
                fullscreen ? 'fixed inset-4 z-50 overflow-auto' : ''
            } ${className}`}
            style={{ boxShadow: 'var(--shadow-card)' }}
        >
            {(title || headerExtra) && (
                <div className="relative flex items-start justify-between gap-4 px-5 pt-6 pb-5">
                    <div>
                        {title && (
                            <h5 className="m-0 text-[14px] leading-[1.4] font-semibold text-[var(--text-card-title)]">
                                {title}
                            </h5>
                        )}
                        {subtitle && <p className="mt-1 mb-0 text-[13px] text-[var(--text-muted)]">{subtitle}</p>}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 text-[var(--text-muted)] transition-all duration-300 ease-in-out">
                        {headerExtra}
                        {expandable && (
                            <button
                                type="button"
                                onClick={() => setFullscreen((prev) => !prev)}
                                className="cursor-pointer rounded p-1 transition-all duration-300 ease-in-out hover:scale-110 hover:text-[#01a9ac]"
                                title={fullscreen ? 'Keluar layar penuh' : 'Perbesar kartu'}
                            >
                                {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                            </button>
                        )}
                        {collapsible && (
                            <button
                                type="button"
                                onClick={() => setMinimized((prev) => !prev)}
                                className="cursor-pointer rounded p-1 transition-all duration-300 ease-in-out hover:scale-110 hover:text-[#01a9ac]"
                                title={minimized ? 'Tampilkan isi' : 'Kecilkan kartu'}
                            >
                                {minimized ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Smooth Adminty-style slideToggle collapse/expand */}
            <div className="spmb-collapse-grid" data-collapsed={minimized ? 'true' : 'false'}>
                <div className="spmb-collapse-inner">
                    <div className={noPadding ? 'p-0' : title ? 'px-5 pt-0 pb-5' : 'p-5'}>{children}</div>

                    {footer && (
                        <div className="border-t border-[var(--border-default)] bg-[var(--surface-card-footer)] px-5 py-3.5">
                            {footer}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
