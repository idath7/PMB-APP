import { Cpu, Tag } from 'lucide-react';

interface AdminEngineFooterProps {
    schoolName: string;
    appName?: string;
    appVersion?: string;
    variant?: 'panel' | 'auth';
    onOpenChangelog?: () => void;
}

const ENGINE_STACK = 'Laravel Rust · React · TypeScript · PostgreSQL';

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
                <span className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[#404E67]/12 bg-white/75 px-3 py-1 font-medium text-[#404E67] backdrop-blur-xs dark:border-white/10 dark:bg-[#1e2736]/80 dark:text-[#cbd5e1]">
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-[#01a9ac]" />
                    <span>Ditenagai oleh {ENGINE_STACK}</span>
                </span>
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

                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--surface-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)]">
                        <Cpu className="h-3.5 w-3.5 shrink-0 text-[#01a9ac]" />
                        <span>{ENGINE_STACK}</span>
                    </span>
                    {appVersion &&
                        (onOpenChangelog ? (
                            <button
                                type="button"
                                onClick={onOpenChangelog}
                                title="Lihat Riwayat Perubahan"
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--surface-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[#01a9ac] transition-colors hover:border-[#01a9ac]"
                            >
                                <Tag className="h-3 w-3 shrink-0" />
                                <span>v{appVersion}</span>
                            </button>
                        ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--surface-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[#01a9ac]">
                                v{appVersion}
                            </span>
                        ))}
                </div>
            </div>
        </footer>
    );
}
