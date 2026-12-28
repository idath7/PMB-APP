import { Link, router } from '@inertiajs/react';
import { ArrowLeft, CalendarRange, CheckCircle2, Info, LogIn, QrCode, Search, UserPlus } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { PortalCustomFontStyle } from '../../components/portal/PortalCustomFontStyle';
import { PortalHelpdeskWidget } from '../../components/portal/PortalHelpdeskWidget';
import { PortalNavbar } from '../../components/portal/PortalNavbar';
import { WhatsAppIcon, buildWhatsAppUrl } from '../../components/ui/BrandIcons';
import { useDateFormat } from '../../lib/datetime';
import { getPortalTypographyStyle } from '../../lib/portalTheme';
import type { PortalChromeData } from '../../types/spmb';

interface PublicRegistrationResult {
    registration_number: string;
    full_name: string;
    nisn: string | null;
    wave_name: string;
    track_name: string;
    major_choices: string[];
    accepted_major: string | null;
    status: string;
    submitted_at: string | null;
    qr_token: string;
}

interface WaveBrief {
    id: number;
    name: string;
    registration_start_date: string;
    registration_end_date: string;
    is_paid_registration: boolean;
    registration_fee: string;
    status: string;
}

interface CheckStatusProps {
    schoolDetail: {
        school_name: string;
        school_level: string;
    };
    portalChrome: PortalChromeData;
    activeYear: { name: string } | null;
    announcementEnabled?: boolean;
    selectionEnabled?: boolean;
    waves?: WaveBrief[];
    query: string;
    result: PublicRegistrationResult | null;
}

function getStatusBadge(status: string, selectionEnabled: boolean): { label: string; bg: string } {
    switch (status) {
        case 'pending_payment':
            return { label: 'Menunggu Pembayaran', bg: '#fe9365' };
        case 'submitted':
            return { label: 'Terkirim — Menunggu Verifikasi', bg: '#01a9ac' };
        case 'under_review':
            return { label: 'Sedang Diverifikasi', bg: '#2dcee3' };
        case 'revision_required':
            return { label: 'Perlu Revisi Berkas', bg: '#fe5d70' };
        case 'verified':
            return { label: 'Terverifikasi Lengkap', bg: '#0ac282' };
        case 'accepted':
            return { label: selectionEnabled ? 'Diterima — Lolos Seleksi' : 'Diterima', bg: '#0ac282' };
        case 'reregistered':
            return { label: 'Daftar Ulang Selesai', bg: '#0ac282' };
        case 'rejected':
            return { label: selectionEnabled ? 'Belum Lolos Seleksi' : 'Belum Diterima', bg: '#fe5d70' };
        default:
            return { label: status, bg: '#404E67' };
    }
}

export default function CheckStatus({
    schoolDetail,
    portalChrome,
    activeYear,
    announcementEnabled,
    selectionEnabled = false,
    waves = [],
    query,
    result,
}: CheckStatusProps) {
    const { formatDateTime, formatDateRange } = useDateFormat();
    const [term, setTerm] = useState(query);
    const isAnnouncementEnabled = announcementEnabled ?? portalChrome.announcement_feature_enabled ?? true;
    const helpdeskWaUrl = buildWhatsAppUrl(
        portalChrome.helpdesk_whatsapp || portalChrome.topbar_whatsapp,
        `Halo Panitia SPMB ${schoolDetail.school_name}, saya ingin menanyakan informasi pendaftaran murid baru.`,
    );

    function handleSearch(event: FormEvent) {
        event.preventDefault();
        router.get('/cek-status', { q: term.trim() || undefined }, { preserveState: true, replace: true });
    }

    const badge = result ? getStatusBadge(result.status, selectionEnabled) : null;

    return (
        <div
            className="spmb-portal-scope min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]"
            style={getPortalTypographyStyle(
                portalChrome.typography ?? portalChrome.portal_font_family,
                portalChrome.portal_font_scale,
            )}
        >
            <PortalCustomFontStyle typography={portalChrome.typography} />

            <PortalNavbar
                schoolName={schoolDetail.school_name}
                schoolLevel={schoolDetail.school_level}
                activeYearName={activeYear?.name}
                compact
                topbarEnabled={portalChrome.topbar_enabled}
                topbarWhatsapp={portalChrome.topbar_whatsapp}
                topbarEmail={portalChrome.topbar_email}
                socialLinks={portalChrome.social_links}
                autoHide={portalChrome.navbar_autohide}
                announcementEnabled={isAnnouncementEnabled}
            />

            <main className="animate-page-enter mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
                <Link
                    href="/"
                    className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-bold text-[#01a9ac] hover:underline"
                >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Kembali ke Beranda Portal</span>
                </Link>

                {!isAnnouncementEnabled ? (
                    <div
                        className="overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)]"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <div className="bg-gradient-to-r from-[#16253b] via-[#135663] to-[#01a9ac] px-6 py-7 text-white sm:px-8">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wider uppercase">
                                <Info className="h-3.5 w-3.5 text-[#0df3a3]" />
                                <span>Informasi Layanan SPMB</span>
                            </span>
                            <h1 className="mt-3 mb-1 text-[21px] font-extrabold sm:text-[24px]">
                                Informasi Pendaftaran {schoolDetail.school_name}
                            </h1>
                            <p className="m-0 text-[13px] text-white/85">
                                {activeYear ? `Tahun Ajaran ${activeYear.name} · ` : ''}
                                Layanan cek pengumuman publik sedang tidak diaktifkan oleh sekolah.
                            </p>
                        </div>

                        <div className="space-y-6 p-6 sm:p-8">
                            <div className="rounded-xl border-l-4 border-[#01a9ac] bg-[#01a9ac]/10 p-4 text-[13.5px] leading-relaxed text-[var(--text-primary)]">
                                Perkembangan pendaftaran dan informasi penerimaan murid baru dapat dipantau langsung
                                melalui <strong>Portal Pendaftar</strong> masing-masing atau melalui loket informasi
                                panitia SPMB sekolah.
                            </div>

                            {waves.length > 0 && (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--text-heading)]">
                                        <CalendarRange className="h-4 w-4 text-[#01a9ac]" />
                                        <span>Jadwal Gelombang Pendaftaran Aktif</span>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        {waves.map((wave) => (
                                            <div
                                                key={wave.id}
                                                className="rounded-xl border border-[var(--border-default)] bg-[var(--surface-canvas)] p-4"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[14px] font-bold text-[var(--text-heading)]">
                                                        {wave.name}
                                                    </span>
                                                    <span
                                                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold text-white ${
                                                            wave.status === 'open' ? 'bg-[#0ac282]' : 'bg-[#64748b]'
                                                        }`}
                                                    >
                                                        {wave.status === 'open' ? 'Dibuka' : 'Terjadwal'}
                                                    </span>
                                                </div>
                                                <div className="mt-1.5 text-[12.5px] text-[var(--text-muted)]">
                                                    {formatDateRange(
                                                        wave.registration_start_date,
                                                        wave.registration_end_date,
                                                        true,
                                                    )}
                                                </div>
                                                <div className="mt-1 text-[12px] font-bold text-[#0ac282]">
                                                    {wave.is_paid_registration
                                                        ? `Biaya: Rp ${Number(wave.registration_fee).toLocaleString('id-ID')}`
                                                        : 'Biaya: Gratis'}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-wrap gap-2.5 border-t border-[var(--border-default)] pt-5">
                                <Link
                                    href="/daftar"
                                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#01a9ac] to-[#0ac282] px-5 py-2.5 text-[13px] font-bold text-white shadow-sm hover:brightness-105"
                                >
                                    <UserPlus className="h-4 w-4" />
                                    <span>Daftar Murid Baru</span>
                                </Link>
                                <Link
                                    href="/login"
                                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#01a9ac] px-5 py-2.5 text-[13px] font-bold text-[#01a9ac] hover:bg-[#01a9ac]/10"
                                >
                                    <LogIn className="h-4 w-4" />
                                    <span>Masuk Portal Pendaftar</span>
                                </Link>
                                {helpdeskWaUrl && (
                                    <a
                                        href={helpdeskWaUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#25D366] px-5 py-2.5 text-[13px] font-bold text-white hover:bg-[#1ebe5d]"
                                    >
                                        <WhatsAppIcon className="h-4 w-4" />
                                        <span>Hubungi Panitia WA</span>
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div
                        className="overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)]"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <div className="bg-gradient-to-r from-[#16253b] via-[#135663] to-[#01a9ac] px-6 py-7 text-white sm:px-8">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wider uppercase">
                                <Search className="h-3.5 w-3.5 text-[#0df3a3]" />
                                <span>{selectionEnabled ? 'Layanan Pengumuman Resmi' : 'Layanan Cek Status'}</span>
                            </span>
                            <h1 className="mt-3 mb-1 text-[21px] font-extrabold sm:text-[24px]">
                                {selectionEnabled ? 'Cek Status Pendaftaran & Hasil Seleksi' : 'Cek Status Pendaftaran'}
                            </h1>
                            <p className="m-0 text-[13px] text-white/80">
                                {schoolDetail.school_name} {activeYear ? `· Tahun Ajaran ${activeYear.name}` : ''}
                            </p>
                        </div>

                        <div className="p-6 sm:p-8">
                            <form onSubmit={handleSearch} noValidate className="flex flex-col gap-2.5 sm:flex-row">
                                <input
                                    type="text"
                                    value={term}
                                    onChange={(e) => setTerm(e.target.value)}
                                    placeholder="Masukkan Nomor Pendaftaran atau NISN..."
                                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] px-4 py-3 text-[13.5px] outline-none transition-colors focus:border-[#01a9ac]"
                                />
                                <button
                                    type="submit"
                                    className="inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#01a9ac] to-[#0ac282] px-6 py-3 text-[13.5px] font-bold text-white shadow-sm transition-all hover:brightness-105"
                                >
                                    <Search className="h-4 w-4" />
                                    <span>Cari Status</span>
                                </button>
                            </form>

                            {query && !result && (
                                <div className="mt-5 rounded-xl border-l-4 border-[#fe9365] bg-[#fe9365]/10 px-4 py-3.5 text-[13px]">
                                    Data pendaftar dengan nomor/NISN <strong>{query}</strong> belum ditemukan atau
                                    formulir belum dikirim secara final.
                                </div>
                            )}

                            {result && badge && (
                                <div className="mt-6 rounded-2xl border border-[var(--border-default)] bg-[var(--surface-canvas)] p-5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-3.5">
                                        <div className="flex items-center gap-2">
                                            <CheckCircle2 className="h-5 w-5 text-[#0ac282]" />
                                            <span className="font-mono text-[15px] font-extrabold text-[#01a9ac]">
                                                {result.registration_number}
                                            </span>
                                        </div>
                                        <span
                                            className="rounded-full px-3.5 py-1 text-[11px] font-bold text-white"
                                            style={{ backgroundColor: badge.bg }}
                                        >
                                            {badge.label}
                                        </span>
                                    </div>

                                    <dl className="mt-4 mb-0 grid grid-cols-1 gap-3.5 text-[13px] sm:grid-cols-2">
                                        <div>
                                            <dt className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                                Nama Calon Murid
                                            </dt>
                                            <dd className="mt-0.5 mb-0 font-bold text-[var(--text-heading)]">
                                                {result.full_name}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                                NISN
                                            </dt>
                                            <dd className="mt-0.5 mb-0 font-semibold">{result.nisn || '—'}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                                Gelombang
                                            </dt>
                                            <dd className="mt-0.5 mb-0 font-semibold">{result.wave_name}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                                Jalur Seleksi
                                            </dt>
                                            <dd className="mt-0.5 mb-0 font-semibold">{result.track_name}</dd>
                                        </div>
                                        <div className="sm:col-span-2">
                                            <dt className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                                Pilihan Jurusan
                                            </dt>
                                            <dd className="mt-1 mb-0 space-y-1 font-semibold">
                                                {result.major_choices.map((choice) => (
                                                    <div key={choice}>{choice}</div>
                                                ))}
                                            </dd>
                                        </div>
                                        {result.accepted_major && (
                                            <div className="rounded-xl bg-[#0ac282]/15 p-3.5 sm:col-span-2">
                                                <dt className="text-[11px] font-bold text-[#0ac282] uppercase">
                                                    Diterima di Jurusan
                                                </dt>
                                                <dd className="mt-0.5 mb-0 text-[15px] font-extrabold text-[#0ac282]">
                                                    {result.accepted_major}
                                                </dd>
                                            </div>
                                        )}
                                    </dl>

                                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-3.5">
                                        <span className="text-[11.5px] text-[var(--text-muted)]">
                                            {result.submitted_at
                                                ? `Dikirim: ${formatDateTime(result.submitted_at)}`
                                                : ''}
                                        </span>
                                        <Link
                                            href={`/verifikasi/${result.qr_token}`}
                                            className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#01a9ac] hover:underline"
                                        >
                                            <QrCode className="h-4 w-4" />
                                            <span>Verifikasi Keaslian Kartu</span>
                                        </Link>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>

            <PortalHelpdeskWidget
                enabled={portalChrome.helpdesk_enabled}
                title={portalChrome.helpdesk_title}
                subtitle={portalChrome.helpdesk_subtitle}
                whatsapp={portalChrome.helpdesk_whatsapp}
                prefillMessage={portalChrome.helpdesk_prefill_message}
                contactHours={portalChrome.contact_hours}
                schoolName={schoolDetail.school_name}
                announcementEnabled={isAnnouncementEnabled}
            />
        </div>
    );
}
