import { Link, usePage } from '@inertiajs/react';
import { AlertTriangle, ArrowLeft, CheckCircle2, QrCode, ShieldCheck } from 'lucide-react';
import { PortalCustomFontStyle } from '../../components/portal/PortalCustomFontStyle';
import { PortalHelpdeskWidget } from '../../components/portal/PortalHelpdeskWidget';
import { PortalNavbar } from '../../components/portal/PortalNavbar';
import { useDateFormat } from '../../lib/datetime';
import { getPortalTypographyStyle } from '../../lib/portalTheme';
import type { PortalChromeData, SharedProps } from '../../types/spmb';

interface VerifiedCardSummary {
    registration_number: string;
    full_name: string;
    nisn: string | null;
    wave_name: string;
    track_name: string;
    major_choices: string[];
    accepted_major: string | null;
    status: string;
    submitted_at: string | null;
}

interface VerifyQrProps {
    schoolDetail: {
        school_name: string;
        school_level: string;
    };
    portalChrome: PortalChromeData;
    token: string;
    verified: boolean;
    hmacVerified?: boolean | null;
    card: VerifiedCardSummary | null;
    qrSvg?: string | null;
}

export default function VerifyQr({
    schoolDetail,
    portalChrome,
    token,
    verified,
    hmacVerified,
    card,
    qrSvg,
}: VerifyQrProps) {
    const { school } = usePage<SharedProps>().props;
    const { formatDateTime } = useDateFormat();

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
                compact
                topbarEnabled={portalChrome.topbar_enabled}
                topbarWhatsapp={portalChrome.topbar_whatsapp}
                topbarEmail={portalChrome.topbar_email}
                socialLinks={portalChrome.social_links}
                autoHide={portalChrome.navbar_autohide}
                announcementEnabled={portalChrome.announcement_feature_enabled}
            />

            <main className="animate-page-enter mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-14">
                <Link
                    href="/"
                    className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-bold text-[#01a9ac] hover:underline"
                >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Kembali ke Beranda Portal</span>
                </Link>

                <div
                    className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-card)] p-6 text-center sm:p-8"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    {school.school_logo_url && (
                        <img
                            src={school.school_logo_url}
                            alt={schoolDetail.school_name}
                            className="mx-auto mb-3 h-12 w-12 rounded-xl border border-[var(--border-default)] bg-white object-contain p-1"
                        />
                    )}
                    <div
                        className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-md ${
                            verified ? 'bg-gradient-to-br from-[#0ac282] to-[#01a9ac]' : 'bg-[#fe5d70]'
                        }`}
                    >
                        {verified ? <CheckCircle2 className="h-7 w-7" /> : <AlertTriangle className="h-7 w-7" />}
                    </div>

                    <h1 className="m-0 text-[19px] font-extrabold text-[var(--text-heading)]">
                        {verified
                            ? 'Kartu Pendaftaran Asli & Terverifikasi'
                            : hmacVerified === false
                              ? 'Tanda Tangan Digital Tidak Valid'
                              : 'Kode Verifikasi Tidak Ditemukan'}
                    </h1>
                    <p className="mt-1.5 mb-4 text-[13px] text-[var(--text-muted)]">
                        {schoolDetail.school_name} · Verifikasi Keaslian Dokumen SPMB
                    </p>

                    <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
                        <span className="inline-flex items-center gap-2 rounded-xl bg-[var(--surface-canvas)] px-3 py-1.5 font-mono text-[12px] text-[var(--text-muted)]">
                            <QrCode className="h-3.5 w-3.5 text-[#01a9ac]" />
                            <span>{token}</span>
                        </span>
                        {hmacVerified === true && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#0ac282]/15 px-3 py-1 text-[11px] font-bold text-[#0ac282]">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                <span>Tanda Tangan Digital Valid</span>
                            </span>
                        )}
                    </div>

                    {verified && qrSvg && (
                        <div
                            className="mx-auto my-4 inline-block rounded-xl border border-[var(--border-default)] bg-white p-2.5 shadow-xs"
                            dangerouslySetInnerHTML={{ __html: qrSvg }}
                        />
                    )}

                    {verified && card && (
                        <dl className="mt-4 mb-0 space-y-2.5 rounded-2xl border border-[var(--border-default)] bg-[var(--surface-canvas)] p-5 text-left text-[13px]">
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--text-muted)]">No. Pendaftaran</dt>
                                <dd className="m-0 font-mono font-extrabold text-[#01a9ac]">
                                    {card.registration_number}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--text-muted)]">Nama Lengkap</dt>
                                <dd className="m-0 font-bold text-[var(--text-heading)]">{card.full_name}</dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--text-muted)]">NISN</dt>
                                <dd className="m-0 font-semibold">{card.nisn || '—'}</dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--text-muted)]">Gelombang / Jalur</dt>
                                <dd className="m-0 font-semibold">
                                    {card.wave_name} · {card.track_name}
                                </dd>
                            </div>
                            {card.accepted_major && (
                                <div className="flex justify-between gap-2 text-[#0ac282]">
                                    <dt className="font-semibold">Diterima di Jurusan</dt>
                                    <dd className="m-0 font-extrabold">{card.accepted_major}</dd>
                                </div>
                            )}
                            {card.submitted_at && (
                                <div className="flex justify-between gap-2">
                                    <dt className="text-[var(--text-muted)]">Waktu Kirim</dt>
                                    <dd className="m-0 font-semibold">{formatDateTime(card.submitted_at)}</dd>
                                </div>
                            )}
                            <div className="border-t border-[var(--border-default)] pt-2.5">
                                <dt className="mb-1 text-[11px] font-bold text-[var(--text-muted)] uppercase">
                                    Pilihan Jurusan
                                </dt>
                                <dd className="m-0 space-y-0.5 font-semibold">
                                    {card.major_choices.map((c) => (
                                        <div key={c}>{c}</div>
                                    ))}
                                </dd>
                            </div>
                        </dl>
                    )}
                </div>
            </main>

            <PortalHelpdeskWidget
                enabled={portalChrome.helpdesk_enabled}
                title={portalChrome.helpdesk_title}
                subtitle={portalChrome.helpdesk_subtitle}
                whatsapp={portalChrome.helpdesk_whatsapp}
                prefillMessage={portalChrome.helpdesk_prefill_message}
                contactHours={portalChrome.contact_hours}
                schoolName={schoolDetail.school_name}
                announcementEnabled={portalChrome.announcement_feature_enabled}
            />
        </div>
    );
}
