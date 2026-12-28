import { Tag } from 'lucide-react';

interface AdminEngineFooterProps {
    schoolName: string;
    appName?: string;
    appVersion?: string;
    variant?: 'panel' | 'auth';
    onOpenChangelog?: () => void;
}

export function AdminEngineFooter({
    schoolName,
    appName,
    appVersion,
    variant = 'panel',
    onOpenChangelog,
}: AdminEngineFooterProps) {
    const year = new Date().getFullYear();

    if (variant === 'auth') {
        return (
            <footer className="relative z-10 mx-auto flex w-full max-w-[1060px] flex-col items-center justify-between gap-2 px-4 pt-1 pb-5 text-center text-[11.5px] text-[#526074] sm:flex-row sm:px-6 sm:text-left dark:text-[#98a6bc]">
                <span>
                    © {year} <strong className="font-semibold text-[#334155] dark:text-[#e2e8f0]">{schoolName}</strong>
                    {appName ? ` · ${appName}` : ''} · Hak cipta dilindungi.
                </span>
                {appVersion && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#404E67]/12 bg-white/75 px-2.5 py-0.5 font-semibold text-[#01a9ac] backdrop-blur-xs dark:border-white/10 dark:bg-[#1e2736]/80">
                        <Tag className="h-3 w-3 shrink-0" />
                        <span>v{appVersion}</span>
                    </span>
                )}
            </footer>
        );
    }

    return (
        <footer className="mt-auto border-t border-[var(--border-default)] bg-[var(--surface-card)]/70 px-4 py-3.5 text-[12px] text-[var(--text-muted)] backdrop-blur-xs sm:px-7">
            <div className="flex flex-col items-center justify-between gap-2.5 text-center sm:flex-row sm:text-left">
                <div>
                    © {year} <strong className="font-semibold text-[var(--text-heading)]">{schoolName}</strong>
                    {appName ? ` · ${appName}` : ''} · Hak cipta dilindungi.
                </div>

                {appVersion && (
                    <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
                        {onOpenChangelog ? (
                            <button
                                type="button"
                                onClick={onOpenChangelog}
                                title="Lihat Riwayat Pembaruan"
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--surface-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[#01a9ac] transition-colors hover:border-[#01a9ac]"
                            >
                                <Tag className="h-3 w-3 shrink-0" />
                                <span>v{appVersion}</span>
                            </button>
                        ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--surface-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[#01a9ac]">
                                v{appVersion}
                            </span>
                        )}
                    </div>
                )}
            </div>
        </footer>
    );
}
