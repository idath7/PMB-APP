import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    ChevronRight,
    Eye,
    EyeOff,
    GraduationCap,
    KeyRound,
    Lock,
    LogIn,
    Moon,
    Search,
    Send,
    ShieldCheck,
    Smartphone,
    Sun,
    User,
    Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { PortalCustomFontStyle } from '../../components/portal/PortalCustomFontStyle';
import { WhatsAppIcon, buildWhatsAppUrl } from '../../components/ui/BrandIcons';
import { NumericInput } from '../../components/ui/NumericInput';
import { ToggleRow } from '../../components/ui/ToggleSwitch';
import { useTheme } from '../../hooks/useTheme';
import { getPortalTypographyStyle } from '../../lib/portalTheme';
import type { AccountPickerItem, AuthPageContext, SharedProps } from '../../types/spmb';

interface WaOtpFlash {
    phone: string;
    masked: string;
    cooldown: number;
}

interface AccountPickerFlash {
    reason: 'password_login' | 'wa_otp';
    accounts: AccountPickerItem[];
}

interface LoginPageProps {
    authContext?: AuthPageContext;
    prefill?: {
        tab?: 'password' | 'whatsapp' | null;
        phone?: string | null;
        identifier?: string | null;
    };
}

export default function Login({ authContext, prefill }: LoginPageProps) {
    const page = usePage<SharedProps>();
    const { school, status } = page.props;
    const flashBag = (page as { flash?: Record<string, unknown> }).flash;
    const otpFlash =
        flashBag?.wa_otp_sent && typeof flashBag.wa_otp_sent === 'object'
            ? (flashBag.wa_otp_sent as WaOtpFlash)
            : undefined;
    const pickerFlash =
        flashBag?.account_picker && typeof flashBag.account_picker === 'object'
            ? (flashBag.account_picker as AccountPickerFlash)
            : undefined;
    const theme = useTheme();

    const allowWaOtp = authContext?.form_config?.allow_wa_otp_login ?? true;
    const openwaEnabled = authContext?.openwa_enabled ?? school.openwa_enabled;
    const waHelpHref = buildWhatsAppUrl(
        authContext?.helpdesk_whatsapp,
        `Halo Panitia SPMB ${school.school_name}, saya membutuhkan bantuan untuk masuk ke akun pendaftaran.`,
    );

    const initialTab: 'password' | 'whatsapp' =
        prefill?.tab === 'whatsapp' && allowWaOtp ? 'whatsapp' : otpFlash && allowWaOtp ? 'whatsapp' : 'password';
    const [activeTab, setActiveTab] = useState<'password' | 'whatsapp'>(initialTab);
    const [showPassword, setShowPassword] = useState(false);
    const [otpRequested, setOtpRequested] = useState(Boolean(otpFlash));
    const [maskedTarget, setMaskedTarget] = useState(otpFlash?.masked ?? '');
    const [cooldown, setCooldown] = useState(otpFlash?.cooldown ?? 0);
    const [pickerAccounts, setPickerAccounts] = useState<AccountPickerItem[] | null>(pickerFlash?.accounts ?? null);
    const [pickerSearch, setPickerSearch] = useState('');
    const [selectingId, setSelectingId] = useState<number | null>(null);
    const [pickerError, setPickerError] = useState<string | null>(null);

    const passwordForm = useForm({
        identifier: prefill?.identifier ?? '',
        password: '',
        remember: false,
    });

    const otpReqForm = useForm({
        phone: otpFlash?.phone ?? prefill?.phone ?? '',
    });

    const otpVerifyForm = useForm({
        phone: otpFlash?.phone ?? prefill?.phone ?? '',
        otp_code: '',
        remember: false,
    });

    useEffect(() => {
        if (!pickerFlash?.accounts?.length) return;
        setPickerAccounts(pickerFlash.accounts);
        setPickerSearch('');
        setPickerError(null);
    }, [pickerFlash]);

    const filteredPickerAccounts = useMemo(() => {
        if (!pickerAccounts) return [];
        const needle = pickerSearch.trim().toLowerCase();
        if (!needle) return pickerAccounts;
        return pickerAccounts.filter(
            (acc) =>
                acc.name.toLowerCase().includes(needle) ||
                (acc.previous_school_name ?? '').toLowerCase().includes(needle) ||
                (acc.birth_date_label ?? '').toLowerCase().includes(needle),
        );
    }, [pickerAccounts, pickerSearch]);

    function handleSelectAccount(userId: number) {
        setSelectingId(userId);
        setPickerError(null);
        router.post(
            '/login/select-account',
            { user_id: userId },
            {
                preserveScroll: true,
                onError: (errs) => {
                    const first = errs.user_id || Object.values(errs)[0];
                    setPickerError(typeof first === 'string' ? first : 'Gagal memilih akun. Silakan coba lagi.');
                },
                onFinish: () => setSelectingId(null),
            },
        );
    }

    useEffect(() => {
        if (!otpFlash) return;
        setActiveTab('whatsapp');
        setOtpRequested(true);
        setMaskedTarget(otpFlash.masked);
        setCooldown(otpFlash.cooldown || 60);
        otpReqForm.setData('phone', otpFlash.phone);
        otpVerifyForm.setData('phone', otpFlash.phone);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [otpFlash]);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = window.setInterval(() => {
            setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => window.clearInterval(timer);
    }, [cooldown]);

    function handlePasswordSubmit(event: FormEvent) {
        event.preventDefault();
        passwordForm.post('/login');
    }

    function handleRequestOtp(event: FormEvent) {
        event.preventDefault();
        otpVerifyForm.setData('phone', otpReqForm.data.phone);
        otpReqForm.post('/login/whatsapp/request', {
            preserveScroll: true,
        });
    }

    function handleVerifyOtp(event: FormEvent) {
        event.preventDefault();
        otpVerifyForm.post('/login/whatsapp/verify', {
            preserveScroll: true,
        });
    }

    const identifierError = passwordForm.errors.identifier || (passwordForm.errors as Record<string, string>).email;

    const applyTypo = Boolean(authContext?.portal_typography?.apply_to_auth_pages);
    const typoStyle = applyTypo ? getPortalTypographyStyle(authContext?.portal_typography) : undefined;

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

            <main className="mx-auto flex max-w-6xl items-center justify-center px-4 py-6 sm:px-6 sm:py-9">
                <div
                    className="animate-page-enter grid w-full max-w-[960px] grid-cols-1 overflow-hidden rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] lg:grid-cols-12"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    {/* Left Brand & Guidance Panel */}
                    <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#142338] via-[#0e4e5c] to-[#088a78] p-6 text-white sm:p-7 lg:col-span-5">
                        <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-[#0df3a3]/15 blur-3xl" />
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

                            <div>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wider uppercase ring-1 ring-white/20">
                                    <ShieldCheck className="h-3.5 w-3.5 text-[#0df3a3]" />
                                    <span>Portal Resmi Calon Murid</span>
                                </span>
                                <h1 className="mt-3 mb-2 text-[22px] leading-snug font-extrabold sm:text-[25px]">
                                    Masuk Mudah Tanpa Ribet Email
                                </h1>
                                <p className="m-0 text-[13.5px] leading-relaxed text-white/85">
                                    Calon murid dapat masuk menggunakan <strong>Nomor WhatsApp</strong>,{' '}
                                    <strong>NISN (10 digit)</strong>, <strong>Alamat Email</strong>, atau langsung
                                    memakai <strong>Kode OTP WhatsApp</strong>.
                                </p>
                            </div>

                            <ul className="m-0 list-none space-y-2.5 p-0 text-[13px] text-white/90">
                                <li className="flex items-start gap-2.5">
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0df3a3]" />
                                    <span>Lengkapi formulir biodata dan unggah berkas persyaratan dari HP.</span>
                                </li>
                                <li className="flex items-start gap-2.5">
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0df3a3]" />
                                    <span>Unduh Kartu Pendaftaran resmi lengkap dengan QR verifikasi.</span>
                                </li>
                                <li className="flex items-start gap-2.5">
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0df3a3]" />
                                    <span>
                                        {authContext?.open_wave_free !== false
                                            ? 'Pendaftaran gratis (Rp 0) dan mudah dipantau kapan saja.'
                                            : 'Pantau seluruh tahapan pendaftaran secara transparan.'}
                                    </span>
                                </li>
                            </ul>
                        </div>

                        {waHelpHref && (
                            <div className="relative z-10 mt-6 rounded-[4px] border border-white/15 bg-white/10 p-3.5 backdrop-blur-sm">
                                <div className="text-[12px] font-semibold text-white/90">Kesulitan saat masuk?</div>
                                <p className="mt-0.5 mb-2 text-[11.5px] text-white/75">
                                    Panitia SPMB siap membantu memulihkan akun atau pendaftaran Anda.
                                </p>
                                <a
                                    href={waHelpHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 py-1 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                                >
                                    <WhatsAppIcon className="h-3.5 w-3.5" />
                                    <span>Hubungi Panitia via WhatsApp</span>
                                </a>
                            </div>
                        )}
                    </div>

                    {/* Right Login Form Panel */}
                    <div className="p-5 sm:p-7 lg:col-span-7">
                        <div className="mb-4">
                            <h2 className="m-0 text-[18px] font-bold text-[var(--text-heading)] sm:text-[19px]">
                                {authContext?.form_config?.login_title || 'Masuk Akun Calon Murid'}
                            </h2>
                            <p className="mt-1 mb-0 text-[12.5px] text-[var(--text-muted)]">
                                {authContext?.form_config?.login_subtitle ||
                                    'Pilih metode masuk yang paling nyaman untuk Anda.'}
                            </p>
                        </div>

                        {status && (
                            <div className="mb-4 flex items-start gap-2 rounded-[4px] border border-[#0ac282]/30 border-l-[3px] border-l-[#0ac282] bg-[#0ac282]/10 px-3.5 py-2.5 text-[12.5px] font-medium text-[#088a5b] dark:text-[#0df3a3]">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>{status}</span>
                            </div>
                        )}

                        {/* Multi-Account Student Picker (shown ONLY after password or OTP is verified) */}
                        {pickerAccounts && pickerAccounts.length > 1 ? (
                            <div className="space-y-3">
                                <div className="rounded-[4px] border border-[#01a9ac]/35 border-l-[3px] border-l-[#01a9ac] bg-[#01a9ac]/[0.06] px-3.5 py-3">
                                    <div className="flex items-start gap-2.5">
                                        <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                                        <div>
                                            <div className="text-[13px] font-semibold text-[var(--text-heading)]">
                                                Pilih Data Siswa yang Ingin Dibuka ({pickerAccounts.length})
                                            </div>
                                            <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                                                Nomor WhatsApp ini terhubung ke beberapa pendaftar. Ketuk salah satu
                                                nama di bawah untuk langsung masuk.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {pickerError && (
                                    <div className="rounded-[4px] border border-[#fe5d70]/40 bg-[#fe5d70]/10 px-3 py-2 text-[12px] font-medium text-[#fe5d70]">
                                        {pickerError}
                                    </div>
                                )}

                                {pickerAccounts.length > 5 && (
                                    <div className="relative">
                                        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                        <input
                                            type="text"
                                            value={pickerSearch}
                                            onChange={(e) => setPickerSearch(e.target.value)}
                                            placeholder="Cari nama siswa atau asal sekolah..."
                                            className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-2 pr-3 pl-9 text-[13px] transition-colors outline-none hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-2 focus:ring-[#01a9ac]/15"
                                        />
                                    </div>
                                )}

                                <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                                    {filteredPickerAccounts.map((acc) => (
                                        <button
                                            key={acc.id}
                                            type="button"
                                            disabled={selectingId !== null}
                                            onClick={() => handleSelectAccount(acc.id)}
                                            className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2.5 text-left transition-colors hover:border-[#01a9ac] hover:bg-[#01a9ac]/[0.05] disabled:opacity-60"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate text-[13px] font-semibold text-[var(--text-heading)]">
                                                    {acc.name}
                                                </div>
                                                <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11.5px] text-[var(--text-muted)]">
                                                    <span>
                                                        {acc.previous_school_name || 'Asal sekolah belum diisi'}
                                                    </span>
                                                    {acc.birth_date_label && (
                                                        <span>· Lahir {acc.birth_date_label}</span>
                                                    )}
                                                    {acc.nisn_masked && <span>· NISN {acc.nisn_masked}</span>}
                                                </div>
                                                <span className="mt-1 inline-block rounded-[3px] bg-[#01a9ac]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#01a9ac]">
                                                    {acc.status_label}
                                                </span>
                                            </div>
                                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] bg-[#01a9ac]/12 text-[#01a9ac]">
                                                <ChevronRight className="h-4 w-4" />
                                            </span>
                                        </button>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setPickerAccounts(null);
                                        setPickerSearch('');
                                        setPickerError(null);
                                    }}
                                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                >
                                    <ArrowLeft className="h-3.5 w-3.5" />
                                    <span>Kembali ke Form Masuk</span>
                                </button>
                            </div>
                        ) : (
                            <>
                                {/* Login Mode Switcher Tabs */}
                                {allowWaOtp && (
                                    <div className="mb-4 grid grid-cols-2 gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-1">
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('password')}
                                            className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-[12.5px] font-semibold transition-all ${
                                                activeTab === 'password'
                                                    ? 'bg-[var(--surface-card)] text-[#01a9ac] shadow-xs'
                                                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                                            }`}
                                        >
                                            <KeyRound className="h-3.5 w-3.5 shrink-0" />
                                            <span>Pakai Sandi</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('whatsapp')}
                                            className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-[12.5px] font-semibold transition-all ${
                                                activeTab === 'whatsapp'
                                                    ? 'bg-[var(--surface-card)] text-[#0ac282] shadow-xs'
                                                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                                            }`}
                                        >
                                            <WhatsAppIcon className="h-3.5 w-3.5 shrink-0 text-[#25D366]" />
                                            <span>Masuk via WA (OTP)</span>
                                        </button>
                                    </div>
                                )}

                                {activeTab === 'password' ? (
                                    <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
                                        <div>
                                            <label
                                                htmlFor="login-identifier"
                                                className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                            >
                                                Nomor WhatsApp, NISN, atau Email{' '}
                                                <span className="text-[#fe5d70]">*</span>
                                            </label>
                                            <div className="relative">
                                                <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                <input
                                                    id="login-identifier"
                                                    type="text"
                                                    autoFocus
                                                    autoComplete="username"
                                                    value={passwordForm.data.identifier}
                                                    onChange={(e) => passwordForm.setData('identifier', e.target.value)}
                                                    placeholder={
                                                        authContext?.form_config?.login_identifier_placeholder ||
                                                        'Contoh: 081234567890 atau 10 digit NISN'
                                                    }
                                                    className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-4 pl-9 text-[13px] text-[var(--text-primary)] transition-colors outline-none focus:ring-2 ${
                                                        identifierError
                                                            ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                            : 'border-[var(--border-input)] hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                                    }`}
                                                />
                                            </div>
                                            <p className="mt-1 mb-0 text-[11.5px] text-[var(--text-muted)]">
                                                Bisa menggunakan Nomor WA terdaftar, NISN (10 digit), atau email.
                                            </p>
                                            {identifierError && (
                                                <p className="mt-1.5 mb-0 text-[12.5px] font-medium text-[#fe5d70]">
                                                    {identifierError}
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                                <label
                                                    htmlFor="login-password"
                                                    className="text-[13px] font-bold text-[var(--text-heading)]"
                                                >
                                                    Kata Sandi <span className="text-[#fe5d70]">*</span>
                                                </label>
                                                <Link
                                                    href="/lupa-sandi"
                                                    className="text-[12.5px] font-bold text-[#01a9ac] hover:underline"
                                                >
                                                    Lupa Kata Sandi?
                                                </Link>
                                            </div>
                                            <div className="relative">
                                                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                <input
                                                    id="login-password"
                                                    type={showPassword ? 'text' : 'password'}
                                                    autoComplete="current-password"
                                                    value={passwordForm.data.password}
                                                    onChange={(e) => passwordForm.setData('password', e.target.value)}
                                                    placeholder="Masukkan kata sandi Anda"
                                                    className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-11 pl-9 text-[13px] text-[var(--text-primary)] transition-colors outline-none focus:ring-2 ${
                                                        passwordForm.errors.password
                                                            ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                            : 'border-[var(--border-input)] hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                                    }`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPassword((prev) => !prev)}
                                                    aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                                                    className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[2px] text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-heading)] dark:hover:bg-white/10"
                                                >
                                                    {showPassword ? (
                                                        <EyeOff className="h-4 w-4" />
                                                    ) : (
                                                        <Eye className="h-4 w-4" />
                                                    )}
                                                </button>
                                            </div>
                                            {passwordForm.errors.password && (
                                                <p className="mt-1.5 mb-0 text-[12.5px] font-medium text-[#fe5d70]">
                                                    {passwordForm.errors.password}
                                                </p>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-between pt-1">
                                            <ToggleRow
                                                size="sm"
                                                checked={passwordForm.data.remember}
                                                onChange={(val) => passwordForm.setData('remember', val)}
                                                label={
                                                    <span className="text-[13px] text-[var(--text-primary)]">
                                                        Tetap masuk di perangkat ini
                                                    </span>
                                                }
                                                className="min-h-[36px] gap-2.5"
                                            />
                                        </div>

                                        <button
                                            type="submit"
                                            disabled={passwordForm.processing}
                                            className="mt-1 flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-65"
                                        >
                                            <LogIn className="h-4 w-4" />
                                            <span>
                                                {passwordForm.processing
                                                    ? 'Memverifikasi...'
                                                    : 'Masuk ke Portal Pendaftar'}
                                            </span>
                                        </button>
                                    </form>
                                ) : (
                                    <div className="space-y-4">
                                        {!openwaEnabled ? (
                                            <div className="rounded-[4px] border border-[#fe9365]/40 border-l-[3px] border-l-[#fe9365] bg-[#fe9365]/10 p-3.5 text-[12.5px]">
                                                <div className="font-semibold text-[var(--text-heading)]">
                                                    Layanan OTP WhatsApp Belum Diaktifkan Sekolah
                                                </div>
                                                <p className="mt-1 mb-2.5 text-[var(--text-muted)]">
                                                    Saat ini pengiriman kode OTP otomatis via WhatsApp belum diaktifkan.
                                                    Silakan masuk menggunakan tab <strong>Pakai Sandi</strong> (bisa
                                                    memakai Nomor WhatsApp atau NISN Anda).
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveTab('password')}
                                                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                                                >
                                                    <KeyRound className="h-3.5 w-3.5" />
                                                    <span>Beralih ke Masuk dengan Sandi</span>
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                {/* Step 1: Request OTP */}
                                                <form onSubmit={handleRequestOtp} noValidate className="space-y-3.5">
                                                    <div>
                                                        <label
                                                            htmlFor="wa-otp-phone"
                                                            className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                                        >
                                                            Nomor WhatsApp Terdaftar{' '}
                                                            <span className="text-[#fe5d70]">*</span>
                                                        </label>
                                                        <div className="flex flex-col gap-2.5 sm:flex-row">
                                                            <div className="flex-1">
                                                                <NumericInput
                                                                    id="wa-otp-phone"
                                                                    maxLength={15}
                                                                    autoComplete="tel"
                                                                    value={otpReqForm.data.phone}
                                                                    onChange={(val) => {
                                                                        otpReqForm.setData('phone', val);
                                                                        otpVerifyForm.setData('phone', val);
                                                                    }}
                                                                    placeholder="081234567890"
                                                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] text-[var(--text-primary)] transition-colors outline-none hover:border-[#01a9ac]/70 focus:border-[#0ac282] focus:ring-2 focus:ring-[#0ac282]/15"
                                                                />
                                                            </div>
                                                            <button
                                                                type="submit"
                                                                disabled={otpReqForm.processing || cooldown > 0}
                                                                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3.5 py-2 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                                                            >
                                                                <Send className="h-4 w-4" />
                                                                <span>
                                                                    {otpReqForm.processing
                                                                        ? 'Mengirim...'
                                                                        : cooldown > 0
                                                                          ? `Kirim Ulang (${cooldown}d)`
                                                                          : otpRequested
                                                                            ? 'Kirim Ulang OTP'
                                                                            : 'Kirim Kode OTP'}
                                                                </span>
                                                            </button>
                                                        </div>
                                                        {otpReqForm.errors.phone && (
                                                            <p className="mt-1.5 mb-0 text-[12.5px] font-medium text-[#fe5d70]">
                                                                {otpReqForm.errors.phone}
                                                            </p>
                                                        )}
                                                    </div>
                                                </form>

                                                {/* Step 2: Verify 6-digit OTP */}
                                                {otpRequested && (
                                                    <form
                                                        onSubmit={handleVerifyOtp}
                                                        noValidate
                                                        className="space-y-3.5 rounded-[4px] border border-[#0ac282]/30 border-l-[3px] border-l-[#0ac282] bg-[#0ac282]/[0.06] p-3.5 sm:p-4"
                                                    >
                                                        <div className="flex items-start gap-2.5 text-[12.5px] text-[var(--text-primary)]">
                                                            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#0ac282]" />
                                                            <span>
                                                                Masukkan <strong>6 digit kode OTP</strong> yang dikirim
                                                                ke WhatsApp{' '}
                                                                <strong>
                                                                    {maskedTarget || otpVerifyForm.data.phone}
                                                                </strong>{' '}
                                                                (berlaku 5 menit).
                                                            </span>
                                                        </div>

                                                        <div>
                                                            <label
                                                                htmlFor="wa-otp-code"
                                                                className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                                            >
                                                                Kode OTP (6 Digit Angka){' '}
                                                                <span className="text-[#fe5d70]">*</span>
                                                            </label>
                                                            <NumericInput
                                                                id="wa-otp-code"
                                                                exactLength={6}
                                                                showCounter
                                                                autoFocus
                                                                autoComplete="one-time-code"
                                                                value={otpVerifyForm.data.otp_code}
                                                                onChange={(val) =>
                                                                    otpVerifyForm.setData('otp_code', val)
                                                                }
                                                                placeholder="______"
                                                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-3.5 py-2 font-mono text-[16px] tracking-[0.35em] text-[var(--text-heading)] transition-colors outline-none hover:border-[#01a9ac]/70 focus:border-[#0ac282] focus:ring-2 focus:ring-[#0ac282]/15"
                                                            />
                                                            {otpVerifyForm.errors.otp_code && (
                                                                <p className="mt-1.5 mb-0 text-[12.5px] font-medium text-[#fe5d70]">
                                                                    {otpVerifyForm.errors.otp_code}
                                                                </p>
                                                            )}
                                                        </div>

                                                        <ToggleRow
                                                            size="sm"
                                                            variant="success"
                                                            checked={otpVerifyForm.data.remember}
                                                            onChange={(val) => otpVerifyForm.setData('remember', val)}
                                                            label={
                                                                <span className="text-[13px] text-[var(--text-primary)]">
                                                                    Tetap masuk di perangkat ini
                                                                </span>
                                                            }
                                                            className="min-h-[36px] gap-2.5"
                                                        />

                                                        <button
                                                            type="submit"
                                                            disabled={otpVerifyForm.processing}
                                                            className="flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#0ac282] px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-65"
                                                        >
                                                            <LogIn className="h-4 w-4" />
                                                            <span>
                                                                {otpVerifyForm.processing
                                                                    ? 'Memverifikasi OTP...'
                                                                    : 'Verifikasi & Masuk Sekarang'}
                                                            </span>
                                                        </button>
                                                    </form>
                                                )}
                                            </>
                                        )}
                                    </div>
                                )}
                            </>
                        )}

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-4 text-[12.5px]">
                            <span className="text-[var(--text-muted)]">Calon murid baru belum punya akun?</span>
                            <Link
                                href="/daftar"
                                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] border border-[#0ac282] px-3 py-1 text-[12px] font-semibold text-[#0ac282] transition-colors hover:bg-[#0ac282] hover:text-white"
                            >
                                <span>Daftar SPMB Sekarang</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
