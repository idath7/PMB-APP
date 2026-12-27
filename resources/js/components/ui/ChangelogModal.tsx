import { Sparkles, Tag } from 'lucide-react';
import type { ChangelogRelease } from '../../types/spmb';
import { AppModal } from './AppModal';

interface ChangelogModalProps {
    open: boolean;
    onClose: () => void;
    appVersion: string;
    releases: ChangelogRelease[];
}

export function ChangelogModal({ open, onClose, appVersion, releases }: ChangelogModalProps) {
    return (
        <AppModal
            open={open}
            onClose={onClose}
            title="Catatan Pembaruan Aplikasi"
            subtitle={`Versi aktif saat ini: v${appVersion}`}
            size="lg"
            headerIcon={
                <span className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-[#01a9ac]/15 text-[#01a9ac]">
                    <Sparkles className="h-4 w-4" />
                </span>
            }
            footer={
                <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[38px] cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                >
                    Tutup
                </button>
            }
        >
            {releases.length === 0 ? (
                <p className="m-0 py-6 text-center text-[13px] text-[var(--text-muted)]">
                    Belum ada catatan rilis yang tercatat.
                </p>
            ) : (
                <div className="space-y-6">
                    {releases.map((release) => (
                        <div
                            key={release.version}
                            className="rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-4"
                        >
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-2.5">
                                <div className="flex items-center gap-2">
                                    <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#01a9ac] px-2.5 py-0.5 text-[12px] font-bold text-white">
                                        <Tag className="h-3 w-3" />v{release.version}
                                    </span>
                                    {release.version === appVersion && (
                                        <span className="rounded-[4px] bg-[#0ac282]/15 px-2 py-0.5 text-[11px] font-semibold text-[#0ac282]">
                                            Versi Aktif
                                        </span>
                                    )}
                                </div>
                                {release.date && (
                                    <span className="text-[12px] text-[var(--text-muted)]">{release.date}</span>
                                )}
                            </div>

                            <div className="space-y-3">
                                {release.sections.map((section) => (
                                    <div key={section.title}>
                                        <h6 className="mt-0 mb-1.5 text-[12px] font-bold tracking-wide text-[var(--text-heading)] uppercase">
                                            {section.title}
                                        </h6>
                                        <ul className="m-0 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-[var(--text-primary)]">
                                            {section.items.map((item, idx) => (
                                                <li key={idx}>{item}</li>
                                            ))}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </AppModal>
    );
}
