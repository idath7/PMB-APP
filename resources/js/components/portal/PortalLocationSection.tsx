import { Check, Clock, Compass, Copy, ExternalLink, MapPin, Navigation, Phone, X } from 'lucide-react';
import { useState } from 'react';
import type { PortalMapData } from '../../types/spmb';

interface PortalLocationSectionProps {
    mapData: PortalMapData;
    schoolName: string;
    npsn: string | null;
    phone: string | null;
    contactHours: string | null;
}

export function PortalLocationSection({ mapData, schoolName, npsn, phone, contactHours }: PortalLocationSectionProps) {
    const [mapLoaded, setMapLoaded] = useState(false);
    const [copied, setCopied] = useState(false);

    if (!mapData.visible) {
        return null;
    }

    async function handleCopyAddress() {
        if (!mapData.display_address) return;
        try {
            await navigator.clipboard.writeText(mapData.display_address);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard may be unavailable on non-HTTPS local IP; ignore silently.
        }
    }

    const coordText =
        mapData.latitude !== null && mapData.longitude !== null
            ? `${mapData.latitude.toFixed(6)}, ${mapData.longitude.toFixed(6)}`
            : null;

    return (
        <section id="lokasi" className="scroll-mt-24 space-y-5">
            <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 text-[12px] font-extrabold tracking-wider text-[#01a9ac] uppercase">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Lokasi &amp; Akses Kampus</span>
                </div>
                <h2 className="portal-heading-lg m-0 font-extrabold text-[var(--text-heading)]">{mapData.title}</h2>
                {mapData.subtitle && (
                    <p className="m-0 max-w-2xl text-[14px] leading-relaxed text-[var(--text-muted)]">
                        {mapData.subtitle}
                    </p>
                )}
            </div>

            <div className="grid grid-cols-1 gap-5 overflow-hidden rounded-3xl border border-[var(--border-default)] bg-[var(--surface-card)] p-4 shadow-sm sm:p-6 lg:grid-cols-12 lg:gap-6">
                {/* Left Column: Address, Landmark, Contact Hours & Directions */}
                <div className="flex flex-col justify-between gap-5 lg:col-span-5">
                    <div className="space-y-4">
                        <div className="flex items-start gap-3">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#01a9ac] to-[#0ac282] text-white shadow-sm">
                                <MapPin className="h-5 w-5" />
                            </span>
                            <div className="min-w-0">
                                <h3 className="m-0 text-[16px] font-extrabold text-[var(--text-heading)]">
                                    {schoolName}
                                </h3>
                                {npsn && (
                                    <div className="mt-0.5 text-[12px] font-medium text-[var(--text-muted)]">
                                        NPSN {npsn}
                                    </div>
                                )}
                            </div>
                        </div>

                        {mapData.display_address && (
                            <div className="space-y-2 rounded-2xl border border-[var(--border-default)] bg-[var(--surface-canvas)] p-4">
                                <div className="text-[11px] font-bold tracking-wide text-[var(--text-muted)] uppercase">
                                    Alamat Lengkap
                                </div>
                                <p className="m-0 text-[13.5px] leading-relaxed font-medium text-[var(--text-primary)]">
                                    {mapData.display_address}
                                </p>
                                <button
                                    type="button"
                                    onClick={handleCopyAddress}
                                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] px-3 text-[12px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                >
                                    {copied ? (
                                        <>
                                            <Check className="h-3.5 w-3.5 text-[#0ac282]" />
                                            <span className="text-[#0ac282]">Alamat Tersalin</span>
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="h-3.5 w-3.5" />
                                            <span>Salin Alamat</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        )}

                        {mapData.landmark_note && (
                            <div className="flex items-start gap-2.5 rounded-2xl border border-[#fe9365]/30 bg-[#fe9365]/10 p-3.5">
                                <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#e66f3d]" />
                                <div className="min-w-0 text-[12.5px] leading-relaxed text-[var(--text-primary)]">
                                    <span className="font-bold text-[#d96935]">Patokan / Akses: </span>
                                    {mapData.landmark_note}
                                </div>
                            </div>
                        )}

                        {(contactHours || phone || coordText) && (
                            <div className="space-y-2.5 pt-1 text-[13px] text-[var(--text-muted)]">
                                {contactHours && (
                                    <div className="flex items-start gap-2.5">
                                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                                        <span>{contactHours}</span>
                                    </div>
                                )}
                                {phone && (
                                    <div className="flex items-center gap-2.5">
                                        <Phone className="h-4 w-4 shrink-0 text-[#0ac282]" />
                                        <span>{phone}</span>
                                    </div>
                                )}
                                {coordText && (
                                    <div className="flex items-center gap-2.5 font-mono text-[12px]">
                                        <Navigation className="h-4 w-4 shrink-0 text-[#fe9365]" />
                                        <span>{coordText}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col gap-2.5 pt-1 sm:flex-row lg:flex-col xl:flex-row">
                        {mapData.resolved_directions_url && (
                            <a
                                href={mapData.resolved_directions_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#01a9ac] to-[#0ac282] px-4 py-2.5 text-[13px] font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                            >
                                <ExternalLink className="h-4 w-4 shrink-0" />
                                <span>Buka di Google Maps</span>
                            </a>
                        )}
                        {mapData.resolved_embed_url && !mapLoaded && (
                            <button
                                type="button"
                                onClick={() => setMapLoaded(true)}
                                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#01a9ac]/40 bg-[var(--surface-canvas)] px-4 py-2.5 text-[13px] font-bold text-[#01a9ac] transition-colors hover:bg-[#01a9ac]/10"
                            >
                                <Navigation className="h-4 w-4 shrink-0" />
                                <span>Tampilkan Peta</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Right Column: Click-to-Load Interactive Map (100% Offline Until Clicked) */}
                <div className="relative min-h-[280px] overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-canvas)] sm:min-h-[340px] lg:col-span-7 lg:min-h-[380px]">
                    {mapLoaded && mapData.resolved_embed_url ? (
                        <>
                            <iframe
                                src={mapData.resolved_embed_url}
                                title={`Peta Lokasi ${schoolName}`}
                                loading="lazy"
                                allowFullScreen
                                referrerPolicy="no-referrer-when-downgrade"
                                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                                className="h-full min-h-[280px] w-full border-0 sm:min-h-[340px] lg:min-h-[380px]"
                            />
                            <div className="pointer-events-none absolute right-3 bottom-3 flex flex-wrap justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setMapLoaded(false)}
                                    className="pointer-events-auto inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)]/95 px-3 text-[12px] font-semibold text-[var(--text-heading)] shadow-md backdrop-blur-sm transition-colors hover:border-[#fe5d70] hover:text-[#fe5d70]"
                                >
                                    <X className="h-3.5 w-3.5" />
                                    <span>Tutup Peta</span>
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className="spmb-map-placeholder flex h-full min-h-[280px] flex-col items-center justify-center gap-4 px-5 py-8 text-center sm:min-h-[340px] lg:min-h-[380px]">
                            <div className="relative">
                                <span className="absolute -inset-3 rounded-full bg-[#01a9ac]/15" />
                                <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#01a9ac] to-[#0ac282] text-white shadow-lg">
                                    <MapPin className="h-7 w-7" />
                                </span>
                            </div>

                            <div className="max-w-sm space-y-1.5">
                                <div className="text-[15px] font-extrabold text-[var(--text-heading)]">
                                    {schoolName}
                                </div>
                                {coordText && (
                                    <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--surface-card)]/90 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                                        {coordText}
                                    </div>
                                )}
                                <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-muted)]">
                                    {mapData.resolved_embed_url
                                        ? 'Peta interaktif dimuat dari Google Maps saat Anda menekan tombol di bawah agar akses tetap cepat dan hemat kuota.'
                                        : 'Gunakan tombol Buka di Google Maps untuk melihat rute langsung ke lokasi sekolah.'}
                                </p>
                            </div>

                            <div className="flex w-full max-w-xs flex-col gap-2.5 sm:w-auto sm:max-w-none sm:flex-row">
                                {mapData.resolved_embed_url && (
                                    <button
                                        type="button"
                                        onClick={() => setMapLoaded(true)}
                                        className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#01a9ac] px-5 py-2.5 text-[13px] font-bold text-white shadow-md transition-all hover:-translate-y-0.5 hover:bg-[#018e91]"
                                    >
                                        <Navigation className="h-4 w-4 shrink-0" />
                                        <span>Tampilkan Peta Interaktif</span>
                                    </button>
                                )}
                                {mapData.resolved_directions_url && (
                                    <a
                                        href={mapData.resolved_directions_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] shadow-sm transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                    >
                                        <ExternalLink className="h-4 w-4 shrink-0" />
                                        <span>Petunjuk Arah</span>
                                    </a>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
