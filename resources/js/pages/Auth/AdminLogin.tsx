import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    BarChart3,
    CheckCircle2,
    ClipboardCheck,
    Eye,
    EyeOff,
    Globe,
    KeyRound,
    Loader2,
    Lock,
    LogIn,
    Mail,
    Moon,
    RotateCcw,
    Send,
    ShieldCheck,
    Smartphone,
    Sun,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { AdminEngineFooter } from '../../components/adminty/AdminEngineFooter';
import { NumericInput } from '../../components/ui/NumericInput';
import { ToggleRow } from '../../components/ui/ToggleSwitch';
import { useTheme } from '../../hooks/useTheme';
import type { SharedProps } from '../../types/spmb';

interface AdminWaOtpFlash {
    phone: string;
    masked: string;
    cooldown: number;
}

interface AdminLoginProps {
    adminWaOtpAvailable?: boolean;
    adminPasswordResetAvailable?: boolean;
}

const HIGHLIGHTS = [
    {
        icon: ClipboardCheck,
        title: 'Verifikasi & Penilaian Terpadu',
        description: 'Periksa berkas calon murid dan olah skor seleksi secara terstruktur dalam satu layar.',
    },
    {
        icon: BarChart3,
        title: 'Pantauan Kuota & Seleksi Akurat',
        description: 'Kendalikan daya tampung jurusan, simulasi perangkingan, hingga pengesahan daftar ulang.',
    },
    {
        icon: ShieldCheck,
        title: 'Akses Berjenjang & Terekam',
        description: 'Kewenangan disesuaikan per peran panitia lengkap dengan catatan riwayat aktivitas.',
    },
] as const;

export default function AdminLogin({ adminWaOtpAvailable = false }: AdminLoginProps) {
    const page = usePage<SharedProps>();
    const { school, status, appVersion } = page.props;
    const flashBag = (page as { flash?: Record<string, unknown> }).flash;
    const otpFlash =
        flashBag?.admin_wa_otp_sent && typeof flashBag.admin_wa_otp_sent === 'object'
            ? (flashBag.admin_wa_otp_sent as AdminWaOtpFlash)
            : undefined;
    const theme = useTheme();

    const [activeTab, setActiveTab] = useState<'password' | 'whatsapp'>('password');
    const [showPassword, setShowPassword] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);
    const [otpRequested, setOtpRequested] = useState(Boolean(otpFlash));
    const [maskedTarget, setMaskedTarget] = useState(otpFlash?.masked ?? '');
    const [cooldown, setCooldown] = useState(otpFlash?.cooldown ?? 0);

    const passwordForm = useForm({
        identifier: '',
        email: '',
        password: '',
        remember: false,
    });

    const otpReqForm = useForm({
        phone: otpFlash?.phone ?? '',
    });

    const otpVerifyForm = useForm({
        phone: otpFlash?.phone ?? '',
        otp_code: '',
        remember: false,
    });

    useEffect(() => {
        if (!otpFlash || !adminWaOtpAvailable) return;
        setActiveTab('whatsapp');
        setOtpRequested(true);
        setMaskedTarget(otpFlash.masked);
        setCooldown(otpFlash.cooldown || 60);
        otpReqForm.setData('phone', otpFlash.phone);
        otpVerifyForm.setData('phone', otpFlash.phone);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [otpFlash, adminWaOtpAvailable]);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = window.setInterval(() => {
            setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => window.clearInterval(timer);
    }, [cooldown]);

    function handlePasswordSubmit(event: FormEvent) {
        event.preventDefault();
        passwordForm.post('/panitia/auth');
    }

    function handleRequestOtp(event: FormEvent) {
        event.preventDefault();
        otpVerifyForm.setData('phone', otpReqForm.data.phone);
        otpReqForm.post('/panitia/auth/whatsapp/request', {
            preserveScroll: true,
        });
    }

    function handleVerifyOtp(event: FormEvent) {
        event.preventDefault();
        otpVerifyForm.post('/panitia/auth/whatsapp/verify', {
            preserveScroll: true,
        });
    }

    function handlePasswordKeyEvent(event: KeyboardEvent<HTMLInputElement>) {
        setCapsLockOn(event.getModifierState('CapsLock'));
    }

    const logoUrl = school.app_logo_url || school.school_logo_url;
    const isPasswordTab = !adminWaOtpAvailable || activeTab === 'password';
    const identifierError = passwordForm.errors.identifier || passwordForm.errors.email;
    const passwordError = passwordForm.errors.password;
    const topErrorMessage = isPasswordTab
        ? identifierError && passwordError
            ? 'Mohon lengkapi Email / NIP Panitia dan Kata Sandi.'
            : identifierError || passwordError
        : otpRequested
          ? otpVerifyForm.errors.otp_code || otpVerifyForm.errors.phone || otpReqForm.errors.phone
          : otpReqForm.errors.phone;

    return (
        <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#edf1f7] text-[var(--text-primary)] transition-colors dark:bg-[#141b27]">
            <Head title={`Masuk Panitia — ${school.school_name}`} />

            {/* Ambient Offline Atmospheric Background (Pure CSS, Zero External Assets) */}
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
                <div className="absolute -top-32 -left-24 h-80 w-80 rounded-full bg-[#01a9ac]/14 blur-3xl dark:bg-[#01a9ac]/18" />
                <div className="absolute right-[-6rem] -bottom-32 h-96 w-96 rounded-full bg-[#404E67]/14 blur-3xl dark:bg-[#2dcee3]/12" />
                <div
                    className="absolute inset-0 opacity-[0.42] dark:opacity-[0.16]"
                    style={{
                        backgroundImage:
                            'linear-gradient(to right, rgba(64, 78, 103, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(64, 78, 103, 0.08) 1px, transparent 1px)',
                        backgroundSize: '36px 36px',
                    }}
                />
            </div>

            {/* Minimal Floating Top Controls */}
            <header className="relative z-20 mx-auto flex w-full max-w-[1060px] items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-6 sm:pt-6">
                <a
                    href="/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-[6px] border border-[#404E67]/15 bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold text-[#404E67] shadow-xs backdrop-blur-sm transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] dark:border-white/12 dark:bg-[#222c3e]/85 dark:text-[#e2e8f0] dark:hover:border-[#2dcee3] dark:hover:text-[#2dcee3]"
                >
                    <Globe className="h-3.5 w-3.5 shrink-0 text-[#01a9ac]" />
                    <span>Portal Publik</span>
                </a>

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
                    className="inline-flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-[6px] border border-[#404E67]/15 bg-white/85 text-[#404E67] shadow-xs backdrop-blur-sm transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/12 dark:bg-[#222c3e]/85 dark:text-[#e2e8f0] dark:hover:border-[#2dcee3]"
                >
                    {theme.resolvedTheme === 'dark' ? (
                        <Moon className="h-4 w-4 text-[#2dcee3]" />
                    ) : (
                        <Sun className="h-4 w-4 text-[#fe9365]" />
                    )}
                </button>
            </header>

            {/* Centered Executive Split Auth Container */}
            <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-5 sm:px-6 sm:py-8">
                <div
                    className="animate-page-enter grid w-full max-w-[960px] grid-cols-1 overflow-hidden rounded-[12px] border border-[#404E67]/12 bg-[var(--surface-card)] lg:grid-cols-12 dark:border-white/10"
                    style={{
                        boxShadow: '0 22px 55px -16px rgba(24, 34, 52, 0.28), 0 4px 16px rgba(24, 34, 52, 0.08)',
                    }}
                >
                    {/* Left Brand & Security Console Panel */}
                    <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#2b364a] via-[#374660] to-[#0b686e] p-6 text-white sm:p-8 lg:col-span-5 lg:p-9">
                        <div
                            aria-hidden="true"
                            className="spmb-hero-grid-pattern pointer-events-none absolute inset-0 opacity-50"
                        />
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full border border-white/12"
                        />
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -right-12 -bottom-24 h-64 w-64 rounded-full bg-[#01a9ac]/25 blur-3xl"
                        />

                        <div className="relative z-10">
                            <div className="flex items-center gap-3.5">
                                {logoUrl ? (
                                    <div className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white p-1.5 shadow-md ring-2 ring-white/25 sm:h-14 sm:w-14">
                                        <img
                                            src={logoUrl}
                                            alt={school.school_name}
                                            className="h-full w-full object-contain"
                                        />
                                    </div>
                                ) : (
                                    <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-[10px] bg-[#01a9ac] shadow-md ring-2 ring-white/20 sm:h-14 sm:w-14">
                                        <ShieldCheck className="h-6 w-6 text-white" />
                                    </div>
                                )}
                                <div className="min-w-0">
                                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wider uppercase ring-1 ring-white/20">
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#0df3a3]" />
                                        <span>Akses Privat Panitia</span>
                                    </div>
                                    <h1 className="mt-1.5 mb-0 truncate text-[17px] leading-snug font-bold tracking-tight sm:text-[19px]">
                                        {school.school_name}
                                    </h1>
                                </div>
                            </div>

                            <div className="mt-4 flex flex-wrap items-center gap-2 text-[11.5px] text-white/80">
                                <span className="rounded-[4px] bg-white/12 px-2 py-0.5 font-semibold ring-1 ring-white/15">
                                    {school.app_name || 'Portal SPMB'}
                                </span>
                                <span className="rounded-[4px] bg-white/12 px-2 py-0.5 font-semibold ring-1 ring-white/15">
                                    Jenjang {school.school_level}
                                </span>
                                {school.npsn && (
                                    <span className="rounded-[4px] bg-white/12 px-2 py-0.5 font-mono font-semibold ring-1 ring-white/15">
                                        NPSN {school.npsn}
                                    </span>
                                )}
                            </div>

                            <div className="mt-8 hidden space-y-4 lg:block">
                                {HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
                                    <div key={title} className="flex items-start gap-3">
                                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-white/12 text-[#5ad9e9] ring-1 ring-white/15">
                                            <Icon className="h-4 w-4" strokeWidth={1.9} />
                                        </span>
                                        <div>
                                            <div className="text-[13px] font-semibold text-white">{title}</div>
                                            <p className="mt-0.5 mb-0 text-[12px] leading-relaxed text-white/72">
                                                {description}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="relative z-10 mt-7 hidden rounded-[8px] border border-white/15 bg-black/20 p-3.5 text-[11.5px] leading-relaxed text-white/80 backdrop-blur-xs lg:block">
                            <div className="mb-1 flex items-center gap-1.5 font-semibold text-white">
                                <Lock className="h-3.5 w-3.5 text-[#0df3a3]" />
                                <span>Himbauan Keamanan Akun</span>
                            </div>
                            Jaga kerahasiaan kata sandi serta kode OTP panitia, dan selalu klik tombol{' '}
                            <strong>Keluar</strong> setelah selesai bertugas di perangkat bersama.
                        </div>
                    </section>

                    {/* Right Authentication Form Panel */}
                    <section className="relative flex flex-col justify-between bg-[var(--surface-card)] lg:col-span-7">
                        <div
                            aria-hidden="true"
                            className="h-1 w-full bg-gradient-to-r from-[#01a9ac] via-[#2dcee3] to-[#0ac282]"
                        />

                        <div className="flex-1 p-6 sm:p-8 lg:p-10">
                            <div className="mb-5">
                                <div className="mb-2 inline-flex items-center gap-1.5 text-[11.5px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                    <Lock className="h-3.5 w-3.5" />
                                    <span>Konsol Administrasi SPMB</span>
                                </div>
                                <h2 className="m-0 text-[22px] leading-tight font-bold tracking-tight text-[var(--text-heading)] sm:text-[24px]">
                                    Masuk Panel Panitia
                                </h2>
                                <p className="mt-1.5 mb-0 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                                    {adminWaOtpAvailable
                                        ? 'Pilih masuk dengan Username (Email / NIP) & kata sandi atau verifikasi cepat via kode OTP WhatsApp.'
                                        : 'Gunakan Email atau NIP beserta kata sandi akun panitia resmi sekolah Anda.'}
                                </p>
                            </div>

                            {adminWaOtpAvailable && (
                                <div
                                    role="tablist"
                                    aria-label="Metode masuk panitia"
                                    className="mb-5 grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-1"
                                >
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={activeTab === 'password'}
                                        onClick={() => setActiveTab('password')}
                                        className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-2.5 py-2 text-[12.5px] font-semibold transition-all ${
                                            activeTab === 'password'
                                                ? 'bg-[var(--surface-card)] text-[#01a9ac] shadow-xs'
                                                : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                                        }`}
                                    >
                                        <Mail className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate">Username & Sandi</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={activeTab === 'whatsapp'}
                                        onClick={() => setActiveTab('whatsapp')}
                                        className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-2.5 py-2 text-[12.5px] font-semibold transition-all ${
                                            activeTab === 'whatsapp'
                                                ? 'bg-[var(--surface-card)] text-[#0ac282] shadow-xs'
                                                : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                                        }`}
                                    >
                                        <Smartphone className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate">OTP WhatsApp</span>
                                    </button>
                                </div>
                            )}

                            {status && (
                                <div className="mb-5 flex items-start gap-2.5 rounded-[6px] border border-[#0ac282]/30 bg-[#0ac282]/10 px-3.5 py-2.5 text-[13px] text-[#07885b] dark:text-[#0df3a3]">
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span>{status}</span>
                                </div>
                            )}

                            {topErrorMessage && (
                                <div
                                    role="alert"
                                    className="mb-5 flex items-start gap-2.5 rounded-[6px] border border-[#fe5d70]/35 bg-[#fe5d70]/10 px-3.5 py-2.5 text-[13px] text-[#c93448] dark:text-[#ff8a98]"
                                >
                                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span>{topErrorMessage}</span>
                                </div>
                            )}

                            {isPasswordTab ? (
                                <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
                                    <div>
                                        <label
                                            htmlFor="admin-identifier"
                                            className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Email atau NIP Panitia
                                        </label>
                                        <div className="relative">
                                            <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                            <input
                                                id="admin-identifier"
                                                type="text"
                                                required
                                                autoFocus
                                                autoComplete="username"
                                                value={passwordForm.data.identifier}
                                                onChange={(e) => passwordForm.setData('identifier', e.target.value)}
                                                placeholder="panitia@sekolah.sch.id atau NIP"
                                                className={`min-h-[46px] w-full rounded-[6px] border bg-[var(--surface-input)] py-2.5 pr-3.5 pl-10 text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                    identifierError
                                                        ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                        : 'border-[var(--border-input)] focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                                }`}
                                            />
                                        </div>
                                        {identifierError && (
                                            <p className="mt-1.5 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                {identifierError}
                                            </p>
                                        )}
                                    </div>

                                    <div>
                                        <div className="mb-1.5 flex items-center justify-between gap-2">
                                            <label
                                                htmlFor="admin-password"
                                                className="block text-[13px] font-semibold text-[var(--text-heading)]"
                                            >
                                                Kata Sandi
                                            </label>
                                            {capsLockOn && (
                                                <span className="inline-flex items-center gap-1 rounded bg-[#fe9365]/15 px-2 py-0.5 text-[11px] font-semibold text-[#c95d2c] dark:text-[#feb798]">
                                                    Caps Lock Aktif
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                            <input
                                                id="admin-password"
                                                type={showPassword ? 'text' : 'password'}
                                                required
                                                autoComplete="current-password"
                                                value={passwordForm.data.password}
                                                onChange={(e) => passwordForm.setData('password', e.target.value)}
                                                onKeyDown={handlePasswordKeyEvent}
                                                onKeyUp={handlePasswordKeyEvent}
                                                onBlur={() => setCapsLockOn(false)}
                                                placeholder="Masukkan kata sandi akun"
                                                className={`min-h-[46px] w-full rounded-[6px] border bg-[var(--surface-input)] py-2.5 pr-12 pl-10 text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                    passwordForm.errors.password
                                                        ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                        : 'border-[var(--border-input)] focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                                }`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword((prev) => !prev)}
                                                aria-label={
                                                    showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'
                                                }
                                                title={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                                                className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[5px] text-[var(--text-muted)] transition-colors hover:bg-black/5 hover:text-[#01a9ac] dark:hover:bg-white/8"
                                            >
                                                {showPassword ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                        {passwordError && (
                                            <p className="mt-1.5 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                {passwordError}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                        <ToggleRow
                                            size="sm"
                                            checked={passwordForm.data.remember}
                                            onChange={(val) => passwordForm.setData('remember', val)}
                                            label={
                                                <span className="text-[13px] text-[var(--text-primary)]">
                                                    Ingat sesi panitia
                                                </span>
                                            }
                                            className="min-h-[36px] gap-2.5"
                                        />
                                        <Link
                                            href="/panitia/lupa-sandi"
                                            className="inline-flex min-h-[36px] items-center text-[12.5px] font-semibold text-[#01a9ac] transition-colors hover:underline"
                                        >
                                            Lupa kata sandi?
                                        </Link>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={passwordForm.processing}
                                        className="mt-3 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-gradient-to-r from-[#01a9ac] to-[#018e91] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(1,169,172,0.55)] transition-all hover:brightness-105 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-70"
                                    >
                                        {passwordForm.processing ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                <span>Memverifikasi Akun...</span>
                                            </>
                                        ) : (
                                            <>
                                                <LogIn className="h-4 w-4" />
                                                <span>Masuk Panel Administrasi</span>
                                            </>
                                        )}
                                    </button>
                                </form>
                            ) : !otpRequested ? (
                                <form onSubmit={handleRequestOtp} noValidate className="space-y-4">
                                    <div>
                                        <label
                                            htmlFor="admin-wa-phone"
                                            className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Nomor WhatsApp Panitia Terdaftar
                                        </label>
                                        <div className="relative">
                                            <Smartphone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                            <NumericInput
                                                id="admin-wa-phone"
                                                required
                                                autoFocus
                                                maxLength={15}
                                                autoComplete="tel"
                                                value={otpReqForm.data.phone}
                                                onChange={(digits) => otpReqForm.setData('phone', digits)}
                                                placeholder="0812xxxxxxxx"
                                                className={`min-h-[46px] w-full rounded-[6px] border bg-[var(--surface-input)] py-2.5 pr-3.5 pl-10 font-mono text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                    otpReqForm.errors.phone
                                                        ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                        : 'border-[var(--border-input)] focus:border-[#0ac282] focus:ring-[#0ac282]/15'
                                                }`}
                                            />
                                        </div>
                                        <p className="mt-1.5 mb-0 text-[12px] text-[var(--text-muted)]">
                                            Hanya angka tanpa spasi. Sistem akan mengirim kode OTP 6 digit yang berlaku
                                            selama 5 menit.
                                        </p>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={otpReqForm.processing || cooldown > 0}
                                        className="mt-3 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-gradient-to-r from-[#0ac282] to-[#079966] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(10,194,130,0.5)] transition-all hover:brightness-105 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-70"
                                    >
                                        {otpReqForm.processing ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                <span>Mengirim Kode OTP...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Send className="h-4 w-4" />
                                                <span>
                                                    {cooldown > 0
                                                        ? `Tunggu ${cooldown} detik untuk Kirim Ulang`
                                                        : 'Kirim Kode OTP WhatsApp'}
                                                </span>
                                            </>
                                        )}
                                    </button>
                                </form>
                            ) : (
                                <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#0ac282]/30 bg-[#0ac282]/10 px-3.5 py-2.5 text-[12.5px] text-[#07885b] dark:text-[#0df3a3]">
                                        <span className="inline-flex items-center gap-2">
                                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                                            <span>
                                                Kode OTP dikirim ke{' '}
                                                <strong>{maskedTarget || otpVerifyForm.data.phone}</strong>
                                            </span>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setOtpRequested(false);
                                                otpVerifyForm.setData('otp_code', '');
                                            }}
                                            className="inline-flex cursor-pointer items-center gap-1 font-semibold underline hover:opacity-80"
                                        >
                                            <RotateCcw className="h-3 w-3" />
                                            <span>Ganti Nomor</span>
                                        </button>
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="admin-wa-otp"
                                            className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Kode OTP (6 Digit)
                                        </label>
                                        <NumericInput
                                            id="admin-wa-otp"
                                            required
                                            autoFocus
                                            exactLength={6}
                                            autoComplete="one-time-code"
                                            value={otpVerifyForm.data.otp_code}
                                            onChange={(digits) => otpVerifyForm.setData('otp_code', digits)}
                                            placeholder="000000"
                                            className={`min-h-[50px] w-full rounded-[6px] border bg-[var(--surface-input)] px-4 py-2.5 text-center font-mono text-[20px] font-bold tracking-[0.45em] text-[var(--text-heading)] transition-all outline-none focus:ring-3 ${
                                                otpVerifyForm.errors.otp_code
                                                    ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                    : 'border-[var(--border-input)] focus:border-[#0ac282] focus:ring-[#0ac282]/15'
                                            }`}
                                        />
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                        <ToggleRow
                                            size="sm"
                                            checked={otpVerifyForm.data.remember}
                                            onChange={(val) => otpVerifyForm.setData('remember', val)}
                                            label={
                                                <span className="text-[13px] text-[var(--text-primary)]">
                                                    Ingat sesi panitia
                                                </span>
                                            }
                                            className="min-h-[36px] gap-2.5"
                                        />

                                        <button
                                            type="button"
                                            disabled={cooldown > 0 || otpReqForm.processing}
                                            onClick={() =>
                                                otpReqForm.post('/panitia/auth/whatsapp/request', {
                                                    preserveScroll: true,
                                                })
                                            }
                                            className="min-h-[34px] cursor-pointer text-[12.5px] font-semibold text-[#01a9ac] hover:underline disabled:cursor-not-allowed disabled:text-[var(--text-muted)] disabled:no-underline"
                                        >
                                            {cooldown > 0 ? `Kirim ulang (${cooldown}d)` : 'Kirim Ulang Kode'}
                                        </button>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={otpVerifyForm.processing || otpVerifyForm.data.otp_code.length !== 6}
                                        className="mt-2 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-gradient-to-r from-[#0ac282] to-[#079966] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(10,194,130,0.5)] transition-all hover:brightness-105 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-65"
                                    >
                                        {otpVerifyForm.processing ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                <span>Memverifikasi Kode OTP...</span>
                                            </>
                                        ) : (
                                            <>
                                                <ShieldCheck className="h-4 w-4" />
                                                <span>Verifikasi & Masuk Panel</span>
                                            </>
                                        )}
                                    </button>
                                </form>
                            )}

                            <p className="mt-5 mb-0 flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)] lg:hidden">
                                <Lock className="h-3.5 w-3.5 shrink-0 text-[#01a9ac]" />
                                <span>Halaman khusus panitia resmi. Selalu keluar setelah selesai bertugas.</span>
                            </p>
                        </div>

                        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] bg-[var(--surface-card-footer)] px-6 py-3.5 text-[11.5px] text-[var(--text-muted)] sm:px-8 lg:px-10">
                            <span className="inline-flex items-center gap-1.5">
                                <ShieldCheck className="h-3.5 w-3.5 text-[#0ac282]" />
                                <span>Akses Terisolasi & Terproteksi</span>
                            </span>
                            <span className="font-medium">
                                {school.app_name || 'Portal SPMB'}
                                {appVersion ? ` · v${appVersion}` : ''}
                            </span>
                        </footer>
                    </section>
                </div>
            </main>

            <AdminEngineFooter
                schoolName={school.school_name}
                appName={school.app_name || 'Portal SPMB'}
                variant="auth"
            />
        </div>
    );
}
