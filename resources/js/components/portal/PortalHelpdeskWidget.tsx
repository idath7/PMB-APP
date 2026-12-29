import { Clock, ExternalLink, MessageSquare, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { WhatsAppIcon, buildWhatsAppUrl } from '../ui/BrandIcons';

interface PortalHelpdeskWidgetProps {
    enabled: boolean;
    title: string;
    subtitle: string | null;
    whatsapp: string | null;
    prefillMessage: string | null;
    contactHours: string | null;
    schoolName: string;
    announcementEnabled?: boolean;
    selectionEnabled?: boolean;
}

const BASE_QUICK_TOPICS = [
    {
        label: 'Info jadwal & persyaratan',
        message: 'Halo Panitia SPMB, saya ingin menanyakan informasi jadwal gelombang dan persyaratan berkas.',
    },
    {
        label: 'Bantuan pengisian formulir',
        message: 'Halo Panitia SPMB, saya membutuhkan bantuan saat mengisi formulir pendaftaran online.',
    },
];

/**
 * Floating WhatsApp Helpdesk widget for public portal pages.
 * Sets `data-has-helpdesk="true"` on <body> so BackToTopButton stacks cleanly above it.
 */
export function PortalHelpdeskWidget({
    enabled,
    title,
    subtitle,
    whatsapp,
    prefillMessage,
    contactHours,
    schoolName,
    announcementEnabled = true,
    selectionEnabled = false,
}: PortalHelpdeskWidgetProps) {
    const quickTopics = [
        ...BASE_QUICK_TOPICS,
        announcementEnabled
            ? {
                  label: selectionEnabled ? 'Cek status & pengumuman' : 'Cek status pendaftaran',
                  message: selectionEnabled
                      ? 'Halo Panitia SPMB, saya ingin menanyakan status verifikasi dan pengumuman hasil seleksi.'
                      : 'Halo Panitia SPMB, saya ingin menanyakan perkembangan status pendaftaran saya.',
              }
            : {
                  label: 'Info jalur & pendaftaran',
                  message:
                      'Halo Panitia SPMB, saya ingin menanyakan informasi jalur dan ketentuan pendaftaran yang tersedia.',
              },
    ];
    const [open, setOpen] = useState(false);
    const [selectedTopic, setSelectedTopic] = useState<string>(
        prefillMessage?.trim() ||
            `Halo Panitia SPMB ${schoolName}, saya ingin bertanya mengenai pendaftaran murid baru.`,
    );
    const containerRef = useRef<HTMLDivElement>(null);
    const panelPresence = useAnimatedPresence(open, 200);

    const waHref = buildWhatsAppUrl(whatsapp, selectedTopic);
    const active = enabled && Boolean(waHref);

    useEffect(() => {
        if (!active || typeof document === 'undefined') return;
        document.body.setAttribute('data-has-helpdesk', 'true');
        return () => {
            document.body.removeAttribute('data-has-helpdesk');
        };
    }, [active]);

    useEffect(() => {
        if (!open) return;
        const onClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onClickOutside);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onClickOutside);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    if (!active || !waHref) return null;

    return (
        <div
            ref={containerRef}
            className="spmb-fixed-right fixed right-4 bottom-4 z-30 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6 print:hidden"
        >
            {/* Interactive Helpdesk Popover */}
            {panelPresence.mounted && (
                <div
                    role="dialog"
                    aria-label={title || 'Helpdesk Panitia SPMB'}
                    className={`w-[320px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] shadow-2xl transition-all duration-200 ease-out sm:w-[350px] ${
                        panelPresence.isVisible
                            ? 'translate-y-0 scale-100 opacity-100'
                            : 'pointer-events-none translate-y-3 scale-95 opacity-0'
                    }`}
                >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#128C7E] to-[#25D366] px-4 py-4 text-white">
                        <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <WhatsAppIcon className="h-5 w-5 text-white" />
                            </span>
                            <div className="min-w-0">
                                <div className="truncate text-[14.5px] leading-tight font-bold">
                                    {title || 'Helpdesk Panitia SPMB'}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-white/90">
                                    <span className="h-2 w-2 rounded-full bg-[#bbf7d0]" />
                                    <span className="truncate">{schoolName}</span>
                                </div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            aria-label="Tutup Helpdesk"
                            className="shrink-0 cursor-pointer rounded-lg p-1 text-white/85 transition-colors hover:bg-white/20 hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    {/* Body */}
                    <div className="space-y-3.5 p-4">
                        <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-muted)]">
                            {subtitle ||
                                'Pilih topik pertanyaan di bawah untuk langsung terhubung dengan panitia melalui WhatsApp.'}
                        </p>

                        <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
                                <MessageSquare className="h-3.5 w-3.5 text-[#128C7E]" />
                                <span>Pilih Topik Cepat</span>
                            </div>
                            {quickTopics.map((topic) => {
                                const selected = selectedTopic === topic.message;
                                return (
                                    <button
                                        key={topic.label}
                                        type="button"
                                        onClick={() => setSelectedTopic(topic.message)}
                                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-[12.5px] font-semibold transition-colors ${
                                            selected
                                                ? 'border-[#25D366] bg-[#25D366]/10 text-[#0f766e] dark:text-[#4ade80]'
                                                : 'border-[var(--border-default)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:border-[#25D366]/60'
                                        }`}
                                    >
                                        <span>{topic.label}</span>
                                        <span
                                            className={`h-2 w-2 shrink-0 rounded-full ${
                                                selected ? 'bg-[#25D366]' : 'bg-[var(--border-input)]'
                                            }`}
                                        />
                                    </button>
                                );
                            })}
                        </div>

                        {contactHours && (
                            <div className="flex items-center gap-2 rounded-lg bg-[var(--surface-canvas)] px-3 py-2 text-[11.5px] text-[var(--text-muted)]">
                                <Clock className="h-3.5 w-3.5 shrink-0 text-[#01a9ac]" />
                                <span>Jam Layanan: {contactHours}</span>
                            </div>
                        )}

                        <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setOpen(false)}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-[13px] font-bold text-white shadow-sm transition-all hover:bg-[#1ebe5d] hover:shadow-md"
                        >
                            <WhatsAppIcon className="h-4 w-4 text-white" />
                            <span>Chat via WhatsApp</span>
                            <ExternalLink className="h-3.5 w-3.5 opacity-90" />
                        </a>
                    </div>
                </div>
            )}

            {/* Floating WhatsApp Trigger Button */}
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-label="Buka Helpdesk WhatsApp"
                aria-expanded={open}
                className="group inline-flex h-[50px] cursor-pointer items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#128C7E] to-[#25D366] px-3.5 text-white shadow-lg shadow-[#128C7E]/35 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl sm:px-5"
            >
                <span className="relative flex h-6 w-6 items-center justify-center">
                    {!open && (
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/35" />
                    )}
                    {open ? (
                        <X className="relative h-5 w-5" />
                    ) : (
                        <WhatsAppIcon className="relative h-6 w-6 text-white" />
                    )}
                </span>
                <span className="hidden text-[13px] font-bold tracking-tight sm:inline">Helpdesk WA</span>
            </button>
        </div>
    );
}
