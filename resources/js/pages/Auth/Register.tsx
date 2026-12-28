import { Link, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowLeft,
    Calendar,
    CheckCircle2,
    Eye,
    EyeOff,
    GraduationCap,
    KeyRound,
    Lock,
    LogIn,
    Mail,
    Moon,
    School,
    Sparkles,
    Sun,
    User,
    UserPlus,
    Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { PortalCustomFontStyle } from '../../components/portal/PortalCustomFontStyle';
import { WhatsAppIcon, buildWhatsAppUrl } from '../../components/ui/BrandIcons';
import { DateInput } from '../../components/ui/DateInput';
import { NumericInput } from '../../components/ui/NumericInput';
import { useTheme } from '../../hooks/useTheme';
import { getPortalTypographyStyle } from '../../lib/portalTheme';
import type { AuthPageContext, RegisterRecoveryFlash, SharedProps } from '../../types/spmb';

interface RegisterPageProps {
    authContext?: AuthPageContext;
}

export default function Register({ authContext }: RegisterPageProps) {
    const page = usePage<SharedProps>();
    const { school } = page.props;
    const flashBag = (page as { flash?: Record<string, unknown> }).flash;
    const rawRecovery = flashBag?.register_recovery;
    const recovery = rawRecovery && typeof rawRecovery === 'object' ? (rawRecovery as RegisterRecoveryFlash) : null;
    const isPhoneRecovery = Boolean(
        recovery &&
        (recovery.reason === 'phone_shared_prompt' ||
            recovery.reason === 'phone_shared_disabled' ||
            recovery.reason === 'phone_limit_reached'),
    );
    const theme = useTheme();
    const [showPassword, setShowPassword] = useState(false);
    const recoveryRef = useRef<HTMLDivElement>(null);

    const cfg = authContext?.form_config;
    const showEmail = cfg?.register_show_email ?? true;
    const requireEmail = Boolean(cfg?.register_show_email && cfg?.register_require_email);
    const showBirthDate = cfg?.register_show_birth_date ?? true;
    const requireBirthDate = Boolean(showBirthDate && (cfg?.register_require_birth_date ?? true));

    const waHelpHref = buildWhatsAppUrl(
        authContext?.helpdesk_whatsapp,
        `Halo Panitia SPMB ${school.school_name}, saya ingin dibantu proses pendaftaran akun calon murid baru.`,
    );

    const { data, setData, post, processing, errors, transform } = useForm({
        name: '',
        previous_school_name: '',
        phone: '',
        birth_date: '',
        email: '',
        password: '',
        password_confirmation: '',
        confirm_shared_phone: false,
    });

    useEffect(() => {
        if (recovery && recoveryRef.current) {
            recoveryRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [recovery, errors.phone]);

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        transform((current) => ({ ...current, confirm_shared_phone: false }));
        post('/daftar', { preserveScroll: true });
    }

    function handleConfirmSharedPhone() {
        transform((current) => ({ ...current, confirm_shared_phone: true }));
        post('/daftar', {
            preserveScroll: true,
            onFinish: () => {
                transform((current) => ({ ...current, confirm_shared_phone: false }));
            },
        });
    }

    const recoveryIdentifier = recovery?.identifier || recovery?.phone || data.phone || '';
    const loginOtpHref = recovery?.phone
        ? `/login?tab=whatsapp&phone=${encodeURIComponent(recovery.phone)}`
        : '/login?tab=whatsapp';
    const loginPasswordHref = recoveryIdentifier
        ? `/login?tab=password&identifier=${encodeURIComponent(recoveryIdentifier)}`
        : '/login';
    const forgotHref = recoveryIdentifier
        ? `/lupa-sandi?identifier=${encodeURIComponent(recoveryIdentifier)}`
        : '/lupa-sandi';

    const applyTypo = Boolean(authContext?.portal_typography?.apply_to_auth_pages);
    const typoStyle = applyTypo ? getPortalTypographyStyle(authContext?.portal_typography) : undefined;

    const recoveryCard = recovery ? (
        <div
            ref={recoveryRef}
            role="region"
            aria-label="Pilihan tindak lanjut pendaftaran"
            className={`rounded-[4px] border border-l-[3px] px-3.5 py-3 ${
                isPhoneRecovery ? (showBirthDate ? 'order-2 sm:order-3 sm:col-span-2' : 'order-2') : 'mb-4'
            } ${
                recovery.reason === 'phone_shared_prompt'
                    ? 'border-[#01a9ac]/35 border-l-[#01a9ac] bg-[#01a9ac]/[0.06]'
                    : 'border-[#fe9365]/40 border-l-[#fe9365] bg-[#fe9365]/[0.08]'
            }`}
        >
            <div className="min-w-0 space-y-2">
                {recovery.reason === 'phone_shared_prompt' ? (
                    <>
                        <div className="flex items-start gap-2">
                            <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                            <div className="min-w-0 flex-1">
                                <div className="text-[13px] leading-snug font-semibold text-[var(--text-heading)]">
                                    Nomor WA {recovery.masked_phone || recovery.phone} sudah dipakai (
                                    {recovery.existing_count} akun)
                                </div>
                                <p className="mt-0.5 mb-0 text-[12px] leading-snug text-[var(--text-muted)]">
                                    {recovery.is_collective_phone
                                        ? 'Terdaftar sebagai WA Kolektif Guru/Wali (bebas batas jumlah peserta).'
                                        : 'Pilih masuk ke akun lama, atau lanjutkan jika mendaftarkan anak / peserta lain dengan WA yang sama.'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {recovery.can_continue_shared_phone && (
                                <button
                                    type="button"
                                    disabled={processing}
                                    onClick={handleConfirmSharedPhone}
                                    className="inline-flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-65"
                                >
                                    <UserPlus className="h-3.5 w-3.5 shrink-0" />
                                    <span>Ya, Daftar Anak / Peserta Lain</span>
                                </button>
                            )}
                            {recovery.openwa_otp_available && (
                                <Link
                                    href={loginOtpHref}
                                    className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 py-1 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                                >
                                    <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
                                    <span>Masuk via Kode WA</span>
                                </Link>
                            )}
                            <Link
                                href={loginPasswordHref}
                                className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] border border-[#01a9ac] bg-[var(--surface-card)] px-3 py-1 text-[12px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                            >
                                <LogIn className="h-3.5 w-3.5 shrink-0" />
                                <span>Masuk Akun Lama</span>
                            </Link>
                            <Link
                                href={forgotHref}
                                className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1 text-[12px] font-semibold text-[var(--text-heading)] transition-colors hover:border-[#fe9365] hover:text-[#e66f3d]"
                            >
                                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                                <span>Lupa Sandi?</span>
                            </Link>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="flex items-start gap-2">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#e66f3d]" />
                            <div className="min-w-0 flex-1">
                                <div className="text-[13px] leading-snug font-semibold text-[var(--text-heading)]">
                                    {recovery.reason === 'phone_limit_reached'
                                        ? `Batas Nomor WA Tercapai (${recovery.existing_count}/${recovery.max_accounts})`
                                        : recovery.reason === 'phone_shared_disabled'
                                          ? 'Nomor WhatsApp Sudah Terdaftar'
                                          : 'Data Sudah Tercatat & Aman Tersimpan'}
                                </div>
                                <p className="mt-0.5 mb-0 text-[12px] leading-snug text-[var(--text-muted)]">
                                    {recovery.reason === 'phone_limit_reached'
                                        ? 'Masuk ke akun yang ada atau hubungi panitia bila mendaftarkan secara kolektif.'
                                        : 'Tidak perlu mendaftar ulang. Cukup masuk kembali untuk melanjutkan pendaftaran.'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {recovery.openwa_otp_available && (
                                <Link
                                    href={loginOtpHref}
                                    className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 py-1 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                                >
                                    <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
                                    <span>Masuk via Kode WA</span>
                                </Link>
                            )}
                            <Link
                                href={loginPasswordHref}
                                className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-[#018e91]"
                            >
                                <LogIn className="h-3.5 w-3.5 shrink-0" />
                                <span>Masuk dengan Sandi</span>
                            </Link>
                            <Link
                                href={forgotHref}
                                className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1 text-[12px] font-semibold text-[var(--text-heading)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]"
                            >
                                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                                <span>Lupa Sandi</span>
                            </Link>
                            {waHelpHref && (
                                <a
                                    href={waHelpHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] border border-[#0ac282]/50 bg-[#0ac282]/10 px-3 py-1 text-[12px] font-semibold text-[#07885b] transition-colors hover:bg-[#0ac282] hover:text-white dark:text-[#0df3a3]"
                                >
                                    <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
                                    <span>Hubungi Panitia</span>
                                </a>
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>
    ) : null;

    return (
        <div
            className={`relative min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] ${applyTypo ? 'spmb-portal-scope' : ''}`}
            style={typoStyle}
        >
            {applyTypo && <PortalCustomFontStyle typography={authContext?.portal_typography} />}

            {/* Top Minimal Header */}
            <header className="border-b border-[var(--border-default)] bg-[var(--surface-navbar)]/95 backdrop-blur-md">
                <div className="mx-auto flex h-[58px] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
                    <Link
                        href="/"
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1 text-[12px] font-semibold text-[var(--text-heading)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Kembali ke Portal</span>
                    </Link>

                    <button
                        type="button"
                        disabled={theme.globalEnforced}
                        onClick={theme.toggleQuickTheme}
                        aria-label="Ganti Mode Tema"
                        title={
                            theme.globalEnforced
                                ? 'Tema ditetapkan oleh pengaturan sekolah'
                                : theme.resolvedTheme === 'dark'
                                  ? 'Beralih ke Mode Terang'
                                  : 'Beralih ke Mode Gelap'
                        }
                        className="inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-primary)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:opacity-60"
                    >
                        {theme.resolvedTheme === 'dark' ? (
                            <Moon className="h-4 w-4 text-[#2dcee3]" />
                        ) : (
                            <Sun className="h-4 w-4 text-[#fe9365]" />
                        )}
                    </button>
                </div>
            </header>

            <main className="mx-auto flex max-w-6xl items-center justify-center px-4 py-6 sm:px-6 sm:py-8">
                <div
                    className="animate-page-enter grid w-full max-w-[1020px] grid-cols-1 overflow-hidden rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] lg:grid-cols-12"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    {/* Left Brand & Onboarding Summary */}
                    <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#142338] via-[#0e4e5c] to-[#088a78] p-6 text-white sm:p-7 lg:col-span-5">
                        <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-[#0df3a3]/18 blur-3xl" />
                        <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-[#01dbdf]/15 blur-3xl" />

                        <div className="relative z-10 space-y-5">
                            <div className="flex items-center gap-3">
                                {school.school_logo_url || school.app_logo_url ? (
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-white p-1 shadow-sm">
                                        <img
                                            src={(school.school_logo_url || school.app_logo_url) as string}
                                            alt={school.school_name}
                                            className="h-full w-full object-contain"
                                        />
                                    </div>
                                ) : (
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] bg-white/15 ring-1 ring-white/25">
                                        <GraduationCap className="h-5 w-5" />
                                    </div>
                                )}
                                <div className="min-w-0">
                                    <div className="truncate text-[16px] leading-tight font-extrabold">
                                        {school.school_name}
                                    </div>
                                    <div className="truncate text-[12px] text-white/80">
                                        {school.app_name || `Portal SPMB ${school.school_level}`}
                                        {authContext?.active_year_name ? ` · TA ${authContext.active_year_name}` : ''}
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                {authContext?.open_wave_name && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold ring-1 ring-white/20">
                                        <Sparkles className="h-3.5 w-3.5 text-[#0df3a3]" />
                                        <span>{authContext.open_wave_name} Dibuka</span>
                                    </span>
                                )}
                                {authContext?.open_wave_free !== false && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0ac282] px-3 py-1 text-[11px] font-bold text-white shadow-xs">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        <span>Pendaftaran Gratis</span>
                                    </span>
                                )}
                            </div>

                            <div>
                                <h1 className="mt-1 mb-2 text-[22px] leading-snug font-extrabold sm:text-[25px]">
                                    Daftar Mudah dalam 1 Menit
                                </h1>
                                <p className="m-0 text-[13.5px] leading-relaxed text-white/85">
                                    Cukup siapkan <strong>Nomor WhatsApp aktif</strong> (boleh nomor orang tua) dan{' '}
                                    <strong>Tanggal Lahir</strong>. Tidak perlu hafal NISN atau punya email dulu!
                                </p>
                            </div>

                            {/* 3 Simple Steps */}
                            <ol className="m-0 list-none space-y-3 p-0 text-[13px]">
                                {[
                                    {
                                        num: '01',
                                        title: 'Daftar Data Awal',
                                        desc: 'Data Anda langsung tercatat aman di sistem sekolah begitu tombol diklik.',
                                    },
                                    {
                                        num: '02',
                                        title: 'Pilih Jurusan & Lengkapi Biodata',
                                        desc: 'Pilih jalur, jurusan, dan isi NISN (bisa melihat Ijazah / Kartu Keluarga).',
                                    },
                                    {
                                        num: '03',
                                        title: 'Unggah Berkas & Cetak Kartu',
                                        desc: 'Unggah persyaratan dari HP dan unduh Kartu Pendaftaran resmi.',
                                    },
                                ].map((step) => (
                                    <li key={step.num} className="flex items-start gap-3">
                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/18 font-mono text-[11.5px] font-extrabold text-[#0df3a3] ring-1 ring-white/25">
                                            {step.num}
                                        </span>
                                        <div>
                                            <div className="font-bold text-white">{step.title}</div>
                                            <div className="text-[12px] text-white/75">{step.desc}</div>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        </div>

                        {waHelpHref && (
                            <div className="relative z-10 mt-6 rounded-[4px] border border-white/15 bg-white/10 p-3.5 backdrop-blur-sm">
                                <div className="text-[12px] font-semibold text-white/95">Perlu bantuan mendaftar?</div>
                                <p className="mt-0.5 mb-2 text-[11.5px] text-white/75">
                                    {authContext?.contact_hours
                                        ? `Layanan panitia: ${authContext.contact_hours}`
                                        : 'Hubungi panitia SPMB jika mengalami kendala.'}
                                </p>
                                <a
                                    href={waHelpHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 py-1 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                                >
                                    <WhatsAppIcon className="h-3.5 w-3.5" />
                                    <span>Tanya Panitia via WhatsApp</span>
                                </a>
                            </div>
                        )}
                    </div>

                    {/* Right Registration Form Panel */}
                    <div className="p-5 sm:p-7 lg:col-span-7">
                        <div className="mb-4">
                            <h2 className="m-0 text-[18px] font-bold text-[var(--text-heading)] sm:text-[19px]">
                                {cfg?.register_title || 'Formulir Pembuatan Akun Calon Murid'}
                            </h2>
                            <p className="mt-1 mb-0 text-[12.5px] text-[var(--text-muted)]">
                                {cfg?.register_subtitle ||
                                    'Begitu disimpan, data awal Anda langsung tercatat aman di sekolah dan siap dilanjutkan.'}
                            </p>
                        </div>

                        {/* Friendly Non-Blocking Recovery Card for NISN/Email (Phone recovery renders right below Nomor WhatsApp) */}
                        {recovery && !isPhoneRecovery && recoveryCard}

                        <form onSubmit={handleSubmit} noValidate className="space-y-4">
                            <div>
                                <label
                                    htmlFor="reg-name"
                                    className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                >
                                    {authContext?.full_name_label || 'Nama Lengkap Calon Murid'}{' '}
                                    <span className="text-[#fe5d70]">*</span>
                                </label>
                                <div className="relative">
                                    <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                    <input
                                        id="reg-name"
                                        type="text"
                                        autoFocus
                                        autoComplete="name"
                                        value={data.name}
                                        onChange={(e) => setData('name', e.target.value)}
                                        placeholder={
                                            authContext?.full_name_placeholder || 'Sesuai Ijazah / Kartu Keluarga'
                                        }
                                        className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-4 pl-9 text-[13px] text-[var(--text-primary)] transition-colors outline-none focus:ring-2 ${
                                            errors.name
                                                ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                : 'border-[var(--border-input)] hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                        }`}
                                    />
                                </div>
                                {errors.name && (
                                    <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">{errors.name}</p>
                                )}
                            </div>

                            <div>
                                <label
                                    htmlFor="reg-school"
                                    className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                >
                                    {authContext?.previous_school_label || 'Asal Sekolah (SMP / MTs / Sederajat)'}{' '}
                                    <span className="text-[#fe5d70]">*</span>
                                </label>
                                <div className="relative">
                                    <School className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                    <input
                                        id="reg-school"
                                        type="text"
                                        value={data.previous_school_name}
                                        onChange={(e) => setData('previous_school_name', e.target.value)}
                                        placeholder={
                                            authContext?.previous_school_placeholder || 'Contoh: Nama SMP/MTs asal'
                                        }
                                        className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-4 pl-9 text-[13px] text-[var(--text-primary)] transition-colors outline-none focus:ring-2 ${
                                            errors.previous_school_name
                                                ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                : 'border-[var(--border-input)] hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                        }`}
                                    />
                                </div>
                                {authContext?.previous_school_help_text && (
                                    <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                        {authContext.previous_school_help_text}
                                    </p>
                                )}
                                {errors.previous_school_name && (
                                    <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                        {errors.previous_school_name}
                                    </p>
                                )}
                            </div>

                            <div className={`grid grid-cols-1 gap-4 ${showBirthDate ? 'sm:grid-cols-2' : ''}`}>
                                <div className="order-1">
                                    <label
                                        htmlFor="reg-phone"
                                        className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                    >
                                        {authContext?.phone_label || 'Nomor WhatsApp Aktif'}{' '}
                                        <span className="text-[#fe5d70]">*</span>
                                    </label>
                                    <div className="relative">
                                        <WhatsAppIcon className="pointer-events-none absolute top-1/2 left-3 z-10 h-4 w-4 -translate-y-1/2 text-[#25D366]" />
                                        <NumericInput
                                            id="reg-phone"
                                            maxLength={15}
                                            autoComplete="tel"
                                            value={data.phone}
                                            onChange={(val) => setData('phone', val)}
                                            placeholder={authContext?.phone_placeholder || '081234567890'}
                                            className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-3 pl-9 text-[13px] text-[var(--text-primary)] transition-colors outline-none focus:ring-2 ${
                                                errors.phone
                                                    ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                    : 'border-[var(--border-input)] hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                            }`}
                                        />
                                    </div>
                                    <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                        {cfg?.register_phone_help ||
                                            'Hanya angka tanpa spasi. Boleh memakai nomor WA orang tua / wali.'}
                                    </p>
                                    {errors.phone && (
                                        <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                            {errors.phone}
                                        </p>
                                    )}
                                </div>

                                {isPhoneRecovery && recoveryCard}

                                {showBirthDate && (
                                    <div className="order-3 sm:order-2">
                                        <label
                                            htmlFor="reg-birth-date"
                                            className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--text-heading)]"
                                        >
                                            <Calendar className="h-3.5 w-3.5 text-[#01a9ac]" />
                                            <span>
                                                {authContext?.birth_date_label || 'Tanggal Lahir'}{' '}
                                                {requireBirthDate ? (
                                                    <span className="text-[#fe5d70]">*</span>
                                                ) : (
                                                    <span className="font-normal text-[var(--text-muted)]">
                                                        (Opsional)
                                                    </span>
                                                )}
                                            </span>
                                        </label>
                                        <DateInput
                                            id="reg-birth-date"
                                            required={requireBirthDate}
                                            invalid={Boolean(errors.birth_date)}
                                            value={data.birth_date}
                                            onChange={(iso) => setData('birth_date', iso)}
                                            placeholder={
                                                authContext?.birth_date_placeholder || 'Pilih tanggal lahir...'
                                            }
                                            className="w-full"
                                            ariaLabel="Tanggal lahir calon murid"
                                        />
                                        <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                            {cfg?.register_birth_date_help ||
                                                'Sesuai Akta Kelahiran / KK. NISN diisi pada formulir lanjutan.'}
                                        </p>
                                        {errors.birth_date && (
                                            <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                {errors.birth_date}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {showEmail && (
                                <div>
                                    <label
                                        htmlFor="reg-email"
                                        className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                    >
                                        {cfg?.register_email_label || 'Alamat Email'}{' '}
                                        {requireEmail ? (
                                            <span className="text-[#fe5d70]">*</span>
                                        ) : (
                                            <span className="font-normal text-[var(--text-muted)]">
                                                (Opsional — boleh dikosongkan)
                                            </span>
                                        )}
                                    </label>
                                    <div className="relative">
                                        <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                        <input
                                            id="reg-email"
                                            type="email"
                                            autoComplete="email"
                                            value={data.email}
                                            onChange={(e) => setData('email', e.target.value)}
                                            placeholder={
                                                cfg?.register_email_placeholder ||
                                                'Contoh: nama@email.com (kosongkan jika tidak punya)'
                                            }
                                            className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-4 pl-9 text-[13px] text-[var(--text-primary)] transition-colors outline-none focus:ring-2 ${
                                                errors.email
                                                    ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                    : 'border-[var(--border-input)] hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                            }`}
                                        />
                                    </div>
                                    {errors.email && (
                                        <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                            {errors.email}
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="reg-password"
                                        className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                    >
                                        Kata Sandi <span className="text-[#fe5d70]">*</span>
                                    </label>
                                    <div className="relative">
                                        <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                        <input
                                            id="reg-password"
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="new-password"
                                            value={data.password}
                                            onChange={(e) => setData('password', e.target.value)}
                                            placeholder="Minimal 8 karakter"
                                            className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-10 pl-9 text-[13px] text-[var(--text-primary)] transition-colors outline-none focus:ring-2 ${
                                                errors.password
                                                    ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                    : 'border-[var(--border-input)] hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                            }`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                                            className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[2px] text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
                                        >
                                            {showPassword ? (
                                                <EyeOff className="h-4 w-4" />
                                            ) : (
                                                <Eye className="h-4 w-4" />
                                            )}
                                        </button>
                                    </div>
                                    {errors.password && (
                                        <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                            {errors.password}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label
                                        htmlFor="reg-password-confirm"
                                        className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                    >
                                        Ulangi Kata Sandi <span className="text-[#fe5d70]">*</span>
                                    </label>
                                    <div className="relative">
                                        <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                        <input
                                            id="reg-password-confirm"
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="new-password"
                                            value={data.password_confirmation}
                                            onChange={(e) => setData('password_confirmation', e.target.value)}
                                            placeholder="Ketik ulang sandi"
                                            className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-2 pr-4 pl-9 text-[13px] text-[var(--text-primary)] transition-colors outline-none hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-2 focus:ring-[#01a9ac]/15"
                                        />
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={processing}
                                className="mt-1 flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-65"
                            >
                                <UserPlus className="h-4 w-4" />
                                <span>{processing ? 'Menyimpan Data Awal...' : 'Daftar & Lanjut Isi Formulir'}</span>
                            </button>
                        </form>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-4 text-[12.5px]">
                            <span className="text-[var(--text-muted)]">Sudah memiliki akun calon murid?</span>
                            <Link
                                href="/login"
                                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] border border-[#01a9ac] px-3 py-1 text-[12px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                            >
                                <span>Masuk ke Akun</span>
                            </Link>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
