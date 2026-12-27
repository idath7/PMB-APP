import { Compass, ExternalLink, MapPin, Navigation, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ToggleRow } from '../ui/ToggleSwitch';

export interface PortalMapFormValues {
    map_enabled: boolean;
    map_title: string;
    map_subtitle: string;
    map_address_override: string;
    map_landmark_note: string;
    map_embed_url: string;
    map_directions_url: string;
    map_latitude: string;
    map_longitude: string;
}

interface PortalMapCmsTabProps {
    values: PortalMapFormValues;
    errors: Partial<Record<keyof PortalMapFormValues, string>>;
    schoolName: string;
    fallbackAddress: string | null;
    contactHours: string | null;
    onChange: <K extends keyof PortalMapFormValues>(key: K, value: PortalMapFormValues[K]) => void;
}

function extractEmbedSrcPreview(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    let candidate = trimmed;
    if (trimmed.toLowerCase().includes('<iframe')) {
        const match = trimmed.match(/src\s*=\s*["']([^"']+)["']/i);
        if (!match?.[1]) return null;
        candidate = match[1].trim();
    }
    candidate = candidate.replace(/&amp;/g, '&');
    try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'https:') return null;
        const allowedHosts = new Set([
            'www.google.com',
            'google.com',
            'maps.google.com',
            'www.google.co.id',
            'google.co.id',
        ]);
        if (!allowedHosts.has(parsed.hostname.toLowerCase())) return null;
        const p = parsed.pathname.toLowerCase();
        const q = parsed.search.toLowerCase();
        if (
            p.startsWith('/maps/embed') ||
            p.startsWith('/maps/d/embed') ||
            (p.startsWith('/maps') && q.includes('output=embed'))
        ) {
            return `${parsed.origin}${parsed.pathname}${parsed.search}`;
        }
    } catch {
        return null;
    }
    return null;
}

function parseCoordinatePair(raw: string): { lat: string; lng: string } | null {
    const cleaned = raw.trim().replace(/[()]/g, '');
    const parts = cleaned.split(/[,;\s]+/).filter(Boolean);
    if (parts.length !== 2) return null;
    const lat = Number.parseFloat(parts[0]);
    const lng = Number.parseFloat(parts[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat: lat.toFixed(6), lng: lng.toFixed(6) };
}

export function PortalMapCmsTab({
    values,
    errors,
    schoolName,
    fallbackAddress,
    contactHours,
    onChange,
}: PortalMapCmsTabProps) {
    const [coordQuickInput, setCoordQuickInput] = useState('');
    const [coordQuickMsg, setCoordQuickMsg] = useState<string | null>(null);
    const [previewIframeActive, setPreviewIframeActive] = useState(false);

    const extractedEmbed = extractEmbedSrcPreview(values.map_embed_url);
    const parsedLat = Number.parseFloat(values.map_latitude.replace(',', '.'));
    const parsedLng = Number.parseFloat(values.map_longitude.replace(',', '.'));
    const hasValidCoords =
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLng >= -180 &&
        parsedLng <= 180;

    const previewEmbedUrl =
        extractedEmbed ??
        (hasValidCoords
            ? `https://www.google.com/maps?q=${parsedLat.toFixed(6)},${parsedLng.toFixed(6)}&z=16&output=embed`
            : null);

    const previewAddress = values.map_address_override.trim() || fallbackAddress?.trim() || '';
    const previewDirectionsUrl =
        values.map_directions_url.trim() ||
        (hasValidCoords
            ? `https://www.google.com/maps/dir/?api=1&destination=${parsedLat.toFixed(6)},${parsedLng.toFixed(6)}`
            : previewAddress
              ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(previewAddress)}`
              : null);

    function handleApplyQuickCoord() {
        const pair = parseCoordinatePair(coordQuickInput);
        if (!pair) {
            setCoordQuickMsg('Format tidak valid. Contoh: -8.294123, 113.532456');
            return;
        }
        onChange('map_latitude', pair.lat);
        onChange('map_longitude', pair.lng);
        setCoordQuickMsg(`Koordinat diterapkan: ${pair.lat}, ${pair.lng}`);
        setCoordQuickInput('');
    }

    function handleEmbedInputChange(raw: string) {
        const extracted = extractEmbedSrcPreview(raw);
        onChange('map_embed_url', extracted ?? raw);
        setPreviewIframeActive(false);
    }

    const inputClass =
        'w-full rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none transition-colors focus:border-[#01a9ac]';
    const labelClass = 'mb-1 block text-[12px] font-semibold text-[var(--text-heading)]';

    return (
        <div className="space-y-5">
            <div className="rounded-lg border border-[#01a9ac]/25 bg-[#01a9ac]/6 p-4">
                <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#01a9ac] text-white">
                        <MapPin className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 space-y-1">
                        <h3 className="m-0 text-[13.5px] font-bold text-[var(--text-heading)]">
                            Peta Lokasi Sekolah (Mode Hemat Kuota / Click-to-Load)
                        </h3>
                        <p className="m-0 text-[12px] leading-relaxed text-[var(--text-muted)]">
                            Secara bawaan portal hanya menampilkan kartu lokasi ringan tanpa memanggil Google Maps. Peta
                            interaktif baru dimuat saat pengunjung menekan tombol{' '}
                            <strong className="text-[var(--text-heading)]">Tampilkan Peta Interaktif</strong>, sehingga
                            halaman tetap cepat untuk jaringan lambat maupun mode offline.
                        </p>
                    </div>
                </div>
            </div>

            <ToggleRow
                checked={values.map_enabled}
                onChange={(checked) => onChange('map_enabled', checked)}
                label="Tampilkan Bagian Lokasi Sekolah di Portal Publik"
                description="Menampilkan kartu alamat, patokan rute, tombol arah Google Maps, dan peta interaktif Click-to-Load tepat sebelum footer."
            />

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div className="space-y-4 xl:col-span-7">
                    <div className="rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] p-4 space-y-3.5">
                        <h4 className="m-0 text-[13px] font-bold text-[var(--text-heading)]">Informasi Kartu Lokasi</h4>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label htmlFor="map_title" className={labelClass}>
                                    Judul Bagian
                                </label>
                                <input
                                    id="map_title"
                                    type="text"
                                    maxLength={120}
                                    value={values.map_title}
                                    onChange={(e) => onChange('map_title', e.target.value)}
                                    placeholder="Lokasi Sekolah"
                                    className={inputClass}
                                />
                                {errors.map_title && (
                                    <p className="mt-1 text-[11.5px] text-[#fe5d70]">{errors.map_title}</p>
                                )}
                            </div>
                            <div>
                                <label htmlFor="map_landmark_note" className={labelClass}>
                                    Patokan / Catatan Rute (Opsional)
                                </label>
                                <input
                                    id="map_landmark_note"
                                    type="text"
                                    maxLength={300}
                                    value={values.map_landmark_note}
                                    onChange={(e) => onChange('map_landmark_note', e.target.value)}
                                    placeholder="Mis. Seberang alun-alun, gerbang timur"
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="map_subtitle" className={labelClass}>
                                Subjudul / Deskripsi Singkat
                            </label>
                            <textarea
                                id="map_subtitle"
                                rows={2}
                                maxLength={300}
                                value={values.map_subtitle}
                                onChange={(e) => onChange('map_subtitle', e.target.value)}
                                placeholder="Kunjungi kampus kami atau buka petunjuk arah langsung melalui Google Maps."
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label htmlFor="map_address_override" className={labelClass}>
                                Alamat Khusus di Peta (Opsional)
                            </label>
                            <textarea
                                id="map_address_override"
                                rows={2}
                                maxLength={400}
                                value={values.map_address_override}
                                onChange={(e) => onChange('map_address_override', e.target.value)}
                                placeholder={
                                    fallbackAddress
                                        ? `Kosongkan untuk memakai alamat Pengaturan: ${fallbackAddress}`
                                        : 'Contoh: Jl. Pendidikan No. 1, Kota Nusantara'
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="m-0 flex items-center gap-1.5 text-[13px] font-bold text-[var(--text-heading)]">
                                <Compass className="h-4 w-4 text-[#01a9ac]" />
                                <span>Sumber Peta Google Maps (Pilih Salah Satu atau Keduanya)</span>
                            </h4>
                        </div>

                        <div>
                            <div className="mb-1 flex items-center justify-between gap-2">
                                <label
                                    htmlFor="map_embed_url"
                                    className="text-[12px] font-semibold text-[var(--text-heading)]"
                                >
                                    Kode Sematan (&lt;iframe&gt;) atau URL Embed Google Maps
                                </label>
                                {values.map_embed_url && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onChange('map_embed_url', '');
                                            setPreviewIframeActive(false);
                                        }}
                                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#fe5d70] hover:underline"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                        Kosongkan
                                    </button>
                                )}
                            </div>
                            <textarea
                                id="map_embed_url"
                                rows={3}
                                maxLength={2500}
                                value={values.map_embed_url}
                                onChange={(e) => handleEmbedInputChange(e.target.value)}
                                placeholder='Tempel kode <iframe src="https://www.google.com/maps/embed?pb=..."></iframe> atau URL sematan HTTPS langsung.'
                                className={`${inputClass} font-mono text-[12px]`}
                            />
                            <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                Di Google Maps: klik <strong>Bagikan</strong> → tab <strong>Sematkan peta</strong> →{' '}
                                <strong>Salin HTML</strong>, lalu tempel di sini. Sistem otomatis mengambil tautan HTTPS
                                resmi yang aman.
                            </p>
                            {errors.map_embed_url && (
                                <p className="mt-1 mb-0 text-[11.5px] font-medium text-[#fe5d70]">
                                    {errors.map_embed_url}
                                </p>
                            )}
                            {values.map_embed_url.trim() && extractedEmbed && (
                                <p className="mt-1 mb-0 flex items-center gap-1 text-[11.5px] font-semibold text-[#0ac282]">
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    URL sematan Google Maps terverifikasi aman.
                                </p>
                            )}
                        </div>

                        <div className="space-y-2.5 border-t border-[var(--border-default)] pt-3.5">
                            <div className="text-[12px] font-semibold text-[var(--text-heading)]">
                                Atau Gunakan Koordinat (Otomatis Membentuk Peta & Rute)
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row">
                                <input
                                    type="text"
                                    value={coordQuickInput}
                                    onChange={(e) => {
                                        setCoordQuickInput(e.target.value);
                                        setCoordQuickMsg(null);
                                    }}
                                    placeholder="Tempel 1 baris: -8.294123, 113.532456"
                                    className={`${inputClass} flex-1`}
                                />
                                <button
                                    type="button"
                                    onClick={handleApplyQuickCoord}
                                    className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[#01a9ac] bg-[#01a9ac]/10 px-3.5 text-[12px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                                >
                                    Terapkan Koordinat
                                </button>
                            </div>
                            {coordQuickMsg && (
                                <p className="m-0 text-[11px] font-medium text-[var(--text-muted)]">{coordQuickMsg}</p>
                            )}
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label htmlFor="map_latitude" className={labelClass}>
                                        Latitude (-90 s.d. 90)
                                    </label>
                                    <input
                                        id="map_latitude"
                                        type="text"
                                        inputMode="decimal"
                                        value={values.map_latitude}
                                        onChange={(e) => onChange('map_latitude', e.target.value)}
                                        placeholder="-8.294123"
                                        className={inputClass}
                                    />
                                    {errors.map_latitude && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">{errors.map_latitude}</p>
                                    )}
                                </div>
                                <div>
                                    <label htmlFor="map_longitude" className={labelClass}>
                                        Longitude (-180 s.d. 180)
                                    </label>
                                    <input
                                        id="map_longitude"
                                        type="text"
                                        inputMode="decimal"
                                        value={values.map_longitude}
                                        onChange={(e) => onChange('map_longitude', e.target.value)}
                                        placeholder="113.532456"
                                        className={inputClass}
                                    />
                                    {errors.map_longitude && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">{errors.map_longitude}</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="border-t border-[var(--border-default)] pt-3.5">
                            <label htmlFor="map_directions_url" className={labelClass}>
                                Tautan Tombol &ldquo;Buka di Google Maps&rdquo; (Opsional)
                            </label>
                            <input
                                id="map_directions_url"
                                type="url"
                                maxLength={1000}
                                value={values.map_directions_url}
                                onChange={(e) => onChange('map_directions_url', e.target.value)}
                                placeholder="Contoh: https://maps.app.goo.gl/xxxx (kosongkan untuk otomatis dari koordinat/alamat)"
                                className={inputClass}
                            />
                            {errors.map_directions_url && (
                                <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">{errors.map_directions_url}</p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Live Offline-First Preview Card */}
                <div className="xl:col-span-5">
                    <div className="sticky top-4 rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-bold tracking-wide text-[var(--text-heading)] uppercase">
                                Pratinjau Kartu Lokasi
                            </span>
                            <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                    values.map_enabled
                                        ? 'bg-[#0ac282]/15 text-[#0ac282]'
                                        : 'bg-[var(--surface-canvas)] text-[var(--text-muted)]'
                                }`}
                            >
                                {values.map_enabled ? 'Aktif' : 'Nonaktif'}
                            </span>
                        </div>

                        <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                            <div>
                                <div className="text-[14.5px] font-extrabold text-[var(--text-heading)]">
                                    {values.map_title.trim() || 'Lokasi Sekolah'}
                                </div>
                                <p className="mt-1 mb-0 text-[12px] leading-relaxed text-[var(--text-muted)]">
                                    {values.map_subtitle.trim() ||
                                        'Kunjungi kampus kami atau buka petunjuk arah langsung melalui Google Maps.'}
                                </p>
                            </div>

                            {previewAddress && (
                                <div className="flex items-start gap-2 text-[12px] text-[var(--text-primary)]">
                                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#01a9ac]" />
                                    <span className="leading-snug">{previewAddress}</span>
                                </div>
                            )}

                            {values.map_landmark_note.trim() && (
                                <div className="rounded-lg bg-[#fe9365]/12 px-2.5 py-1.5 text-[11.5px] text-[var(--text-primary)]">
                                    <strong className="text-[#d96935]">Patokan:</strong> {values.map_landmark_note}
                                </div>
                            )}

                            {contactHours && (
                                <div className="text-[11px] text-[var(--text-muted)]">Jam layanan: {contactHours}</div>
                            )}

                            <div className="relative h-[220px] overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)]">
                                {previewIframeActive && previewEmbedUrl ? (
                                    <>
                                        <iframe
                                            src={previewEmbedUrl}
                                            title={`Pratinjau Peta ${schoolName}`}
                                            loading="lazy"
                                            referrerPolicy="no-referrer-when-downgrade"
                                            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                                            className="h-full w-full border-0"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setPreviewIframeActive(false)}
                                            className="absolute right-2.5 bottom-2.5 cursor-pointer rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)]/95 px-2.5 py-1 text-[11px] font-semibold text-[var(--text-heading)] shadow-sm backdrop-blur-sm"
                                        >
                                            Tutup Peta
                                        </button>
                                    </>
                                ) : (
                                    <div className="spmb-map-placeholder flex h-full flex-col items-center justify-center gap-2.5 p-4 text-center">
                                        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#01a9ac] to-[#0ac282] text-white shadow-md">
                                            <MapPin className="h-5 w-5" />
                                        </span>
                                        <div className="space-y-0.5">
                                            <div className="text-[12.5px] font-bold text-[var(--text-heading)]">
                                                {schoolName}
                                            </div>
                                            {hasValidCoords && (
                                                <div className="font-mono text-[10.5px] text-[var(--text-muted)]">
                                                    {parsedLat.toFixed(5)}, {parsedLng.toFixed(5)}
                                                </div>
                                            )}
                                        </div>
                                        {previewEmbedUrl ? (
                                            <button
                                                type="button"
                                                onClick={() => setPreviewIframeActive(true)}
                                                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#01a9ac] px-3.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#018e91]"
                                            >
                                                <Navigation className="h-3.5 w-3.5" />
                                                <span>Uji Muat Peta</span>
                                            </button>
                                        ) : (
                                            <span className="text-[11px] text-[var(--text-muted)]">
                                                Isi URL embed atau koordinat untuk mengaktifkan peta interaktif.
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {previewDirectionsUrl && (
                                <a
                                    href={previewDirectionsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#01a9ac]/40 bg-[#01a9ac]/10 px-3 text-[12px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                                >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    <span>Buka di Google Maps</span>
                                </a>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
