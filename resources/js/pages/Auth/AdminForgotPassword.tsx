import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowLeft,
    CheckCircle2,
    Eye,
    EyeOff,
    KeyRound,
    Loader2,
    Lock,
    Moon,
    RotateCcw,
    Send,
    ShieldAlert,
    ShieldCheck,
    Sun,
    UserRound,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { AdminEngineFooter } from '../../components/adminty/AdminEngineFooter';
import { NumericInput } from '../../components/ui/NumericInput';
import { useTheme } from '../../hooks/useTheme';
import type { SharedProps } from '../../types/spmb';

interface AdminResetOtpFlash {
    identifier: string;
    masked: string;
    cooldown: number;
}

interface AdminForgotPasswordProps {
    adminResetAvailable?: boolean;
}

export default function AdminForgotPassword({ adminResetAvailable = false }: AdminForgotPasswordProps) {
    const page = usePage<SharedProps>();
    const { school, appVersion } = page.props;
    const flashBag = (page as { flash?: Record<string, unknown> }).flash;
    const otpFlash =
        flashBag?.admin_reset_otp_sent && typeof flashBag.admin_reset_otp_sent === 'object'
            ? (flashBag.admin_reset_otp_sent as AdminResetOtpFlash)
            : undefined;
    const theme = useTheme();

    const [step, setStep] = useState<1 | 2>(otpFlash ? 2 : 1);
    const [maskedPhone, setMaskedPhone] = useState(otpFlash?.masked ?? '');
    const [cooldown, setCooldown] = useState(otpFlash?.cooldown ?? 0);
    const [showPassword, setShowPassword] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);

    const reqForm = useForm({
        identifier: otpFlash?.identifier ?? '',
    });

    const resetForm = useForm({
        identifier: otpFlash?.identifier ?? '',
        otp_code: '',
        password: '',
        password_confirmation: '',
    });

    useEffect(() => {
        if (!otpFlash || !adminResetAvailable) return;
        setStep(2);
        setMaskedPhone(otpFlash.masked);
        setCooldown(otpFlash.cooldown || 60);
        reqForm.setData('identifier', otpFlash.identifier);
        resetForm.setData('identifier', otpFlash.identifier);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [otpFlash, adminResetAvailable]);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = window.setInterval(() => {
            setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => window.clearInterval(timer);
    }, [cooldown]);

    function handleRequestCode(event: FormEvent) {
        event.preventDefault();
        resetForm.setData('identifier', reqForm.data.identifier);
        reqForm.post('/panitia/lupa-sandi/request', { preserveScroll: true });
    }

    function handleResetSubmit(event: FormEvent) {
        event.preventDefault();
        resetForm.post('/panitia/lupa-sandi/reset', { preserveScroll: true });
    }

    function handlePasswordKeyEvent(event: KeyboardEvent<HTMLInputElement>) {
        setCapsLockOn(event.getModifierState('CapsLock'));
    }

    const logoUrl = school.app_logo_url || school.school_logo_url;
    const topError =
        step === 1
            ? reqForm.errors.identifier
            : resetForm.errors.otp_code ||
              resetForm.errors.password ||
              resetForm.errors.password_confirmation ||
              resetForm.errors.identifier ||
              reqForm.errors.identifier;

    return (
        <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#edf1f7] text-[var(--text-primary)] transition-colors dark:bg-[#141b27]">
            <Head title={`Lupa Kata Sandi Panitia — ${school.school_name}`} />

            {/* Ambient Offline Background */}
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

            {/* Minimal Top Controls */}
            <header className="relative z-20 mx-auto flex w-full max-w-[1060px] items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-6 sm:pt-6">
                <Link
                    href="/panitia/auth"
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-[6px] border border-[#404E67]/15 bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold text-[#404E67] shadow-xs backdrop-blur-sm transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] dark:border-white/12 dark:bg-[#222c3e]/85 dark:text-[#e2e8f0] dark:hover:border-[#2dcee3] dark:hover:text-[#2dcee3]"
                >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#01a9ac]" />
                    <span>Kembali ke Masuk Panitia</span>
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
                    className="inline-flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-[6px] border border-[#404E67]/15 bg-white/85 text-[#404E67] shadow-xs backdrop-blur-sm transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/12 dark:bg-[#222c3e]/85 dark:text-[#e2e8f0] dark:hover:border-[#2dcee3]"
                >
                    {theme.resolvedTheme === 'dark' ? (
                        <Moon className="h-4 w-4 text-[#2dcee3]" />
                    ) : (
                        <Sun className="h-4 w-4 text-[#fe9365]" />
                    )}
                </button>
            </header>

            <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-5 sm:px-6 sm:py-8">
                <div
                    className="animate-page-enter grid w-full max-w-[920px] grid-cols-1 overflow-hidden rounded-[12px] border border-[#404E67]/12 bg-[var(--surface-card)] lg:grid-cols-12 dark:border-white/10"
                    style={{
                        boxShadow: '0 22px 55px -16px rgba(24, 34, 52, 0.28), 0 4px 16px rgba(24, 34, 52, 0.08)',
                    }}
                >
                    {/* Left Brand Panel */}
                    <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#2b364a] via-[#374660] to-[#0b686e] p-6 text-white sm:p-8 lg:col-span-5 lg:p-9">
                        <div
                            aria-hidden="true"
                            className="spmb-hero-grid-pattern pointer-events-none absolute inset-0 opacity-50"
                        />
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -right-12 -bottom-24 h-64 w-64 rounded-full bg-[#01a9ac]/25 blur-3xl"
                        />

                        <div className="relative z-10">
                            <div className="flex items-center gap-3.5">
                                {logoUrl ? (
                                    <div className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white p-1.5 shadow-md ring-2 ring-white/25">
                                        <img
                                            src={logoUrl}
                                            alt={school.school_name}
                                            className="h-full w-full object-contain"
                                        />
                                    </div>
                                ) : (
                                    <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-[10px] bg-[#01a9ac] shadow-md ring-2 ring-white/20">
                                        <ShieldCheck className="h-6 w-6 text-white" />
                                    </div>
                                )}
                                <div className="min-w-0">
                                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wider uppercase ring-1 ring-white/20">
                                        <KeyRound className="h-3 w-3 text-[#0df3a3]" />
                                        <span>Pemulihan Akun Panitia</span>
                                    </div>
                                    <h1 className="mt-1.5 mb-0 truncate text-[17px] leading-snug font-bold tracking-tight sm:text-[18px]">
                                        {school.school_name}
                                    </h1>
                                </div>
                            </div>

                            <div className="mt-7 hidden space-y-3 text-[13px] leading-relaxed text-white/82 lg:block">
                                <p className="m-0 font-semibold text-white">Alur Aman Pemulihan Sandi:</p>
                                <ol className="m-0 list-decimal space-y-2 pl-4">
                                    <li>Masukkan email atau nomor WhatsApp akun panitia aktif Anda.</li>
                                    <li>Terima kode OTP 6 digit pada WhatsApp terdaftar (berlaku 5 menit).</li>
                                    <li>Tetapkan kata sandi baru — seluruh sesi lama otomatis dikeluarkan.</li>
                                </ol>
                            </div>
                        </div>

                        <div className="relative z-10 mt-7 hidden rounded-[8px] border border-white/15 bg-black/20 p-3.5 text-[11.5px] leading-relaxed text-white/80 backdrop-blur-xs lg:block">
                            <div className="mb-1 flex items-center gap-1.5 font-semibold text-white">
                                <Lock className="h-3.5 w-3.5 text-[#0df3a3]" />
                                <span>Proteksi Sesi Otomatis</span>
                            </div>
                            Demi keamanan data sekolah, mengganti kata sandi langsung mencabut akses seluruh perangkat
                            yang sebelumnya masih masuk.
                        </div>
                    </section>

                    {/* Right Form Panel */}
                    <section className="relative flex flex-col justify-between bg-[var(--surface-card)] lg:col-span-7">
                        <div
                            aria-hidden="true"
                            className="h-1 w-full bg-gradient-to-r from-[#01a9ac] via-[#2dcee3] to-[#0ac282]"
                        />

                        <div className="flex-1 p-6 sm:p-8 lg:p-10">
                            <div className="mb-5">
                                <div className="mb-2 inline-flex items-center gap-1.5 text-[11.5px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                    <Lock className="h-3.5 w-3.5" />
                                    <span>Lupa Kata Sandi Panitia</span>
                                </div>
                                <h2 className="m-0 text-[22px] leading-tight font-bold tracking-tight text-[var(--text-heading)] sm:text-[24px]">
                                    Atur Ulang Kata Sandi
                                </h2>
                                <p className="mt-1.5 mb-0 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                                    {adminResetAvailable
                                        ? step === 1
                                            ? 'Masukkan email atau nomor WhatsApp yang terdaftar pada akun panitia Anda.'
                                            : 'Masukkan kode OTP 6 digit dari WhatsApp beserta kata sandi baru Anda.'
                                        : 'Informasi pemulihan akses akun panitia sekolah.'}
                                </p>
                            </div>

                            {!adminResetAvailable ? (
                                <div className="space-y-5">
                                    <div className="flex items-start gap-3 rounded-[8px] border border-[#fe9365]/40 bg-[#fe9365]/10 p-4 text-[13.5px] leading-relaxed text-[var(--text-primary)]">
                                        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#d97706] dark:text-[#feb798]" />
                                        <div>
                                            <div className="font-semibold text-[var(--text-heading)]">
                                                Pemulihan Mandiri via WhatsApp Belum Diaktifkan
                                            </div>
                                            <p className="mt-1 mb-0 text-[13px] text-[var(--text-muted)]">
                                                Untuk mengatur ulang kata sandi akun panitia, silakan hubungi{' '}
                                                <strong>Super Admin</strong> sekolah agar diperbarui melalui menu{' '}
                                                <strong>Akun Panitia</strong>.
                                            </p>
                                        </div>
                                    </div>

                                    <Link
                                        href="/panitia/auth"
                                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] bg-gradient-to-r from-[#01a9ac] to-[#018e91] px-4 py-2.5 text-[14px] font-semibold text-white transition-all hover:brightness-105"
                                    >
                                        <ArrowLeft className="h-4 w-4" />
                                        <span>Kembali ke Halaman Masuk</span>
                                    </Link>
                                </div>
                            ) : (
                                <>
                                    {topError && (
                                        <div
                                            role="alert"
                                            className="mb-5 flex items-start gap-2.5 rounded-[6px] border border-[#fe5d70]/35 bg-[#fe5d70]/10 px-3.5 py-2.5 text-[13px] text-[#c93448] dark:text-[#ff8a98]"
                                        >
                                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                            <span>{topError}</span>
                                        </div>
                                    )}

                                    {step === 1 ? (
                                        <form onSubmit={handleRequestCode} noValidate className="space-y-4">
                                            <div>
                                                <label
                                                    htmlFor="admin-reset-id"
                                                    className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                                >
                                                    Email atau Nomor WhatsApp Panitia
                                                </label>
                                                <div className="relative">
                                                    <UserRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                    <input
                                                        id="admin-reset-id"
                                                        type="text"
                                                        required
                                                        autoFocus
                                                        value={reqForm.data.identifier}
                                                        onChange={(e) => reqForm.setData('identifier', e.target.value)}
                                                        placeholder="panitia@sekolah.sch.id atau 0812xxxxxxxx"
                                                        className={`min-h-[46px] w-full rounded-[6px] border bg-[var(--surface-input)] py-2.5 pr-3.5 pl-10 text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                            reqForm.errors.identifier
                                                                ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                                : 'border-[var(--border-input)] focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                                        }`}
                                                    />
                                                </div>
                                                <p className="mt-1.5 mb-0 text-[12px] text-[var(--text-muted)]">
                                                    Kode pemulihan 6 digit akan dikirim ke nomor WhatsApp yang terdaftar
                                                    pada akun panitia tersebut.
                                                </p>
                                            </div>

                                            <button
                                                type="submit"
                                                disabled={reqForm.processing || cooldown > 0}
                                                className="mt-2 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-gradient-to-r from-[#01a9ac] to-[#018e91] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(1,169,172,0.55)] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70"
                                            >
                                                {reqForm.processing ? (
                                                    <>
                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                        <span>Mengirim Kode Pemulihan...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Send className="h-4 w-4" />
                                                        <span>
                                                            {cooldown > 0
                                                                ? `Tunggu ${cooldown} detik`
                                                                : 'Kirim Kode Pemulihan WhatsApp'}
                                                        </span>
                                                    </>
                                                )}
                                            </button>
                                        </form>
                                    ) : (
                                        <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
                                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#0ac282]/30 bg-[#0ac282]/10 px-3.5 py-2.5 text-[12.5px] text-[#07885b] dark:text-[#0df3a3]">
                                                <span className="inline-flex items-center gap-2">
                                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                                    <span>
                                                        OTP dikirim ke <strong>{maskedPhone}</strong>
                                                    </span>
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setStep(1);
                                                        resetForm.setData('otp_code', '');
                                                    }}
                                                    className="inline-flex cursor-pointer items-center gap-1 font-semibold underline hover:opacity-80"
                                                >
                                                    <RotateCcw className="h-3 w-3" />
                                                    <span>Ganti Akun</span>
                                                </button>
                                            </div>

                                            <div>
                                                <div className="mb-1.5 flex items-center justify-between gap-2">
                                                    <label
                                                        htmlFor="admin-reset-otp"
                                                        className="block text-[13px] font-semibold text-[var(--text-heading)]"
                                                    >
                                                        Kode OTP (6 Digit)
                                                    </label>
                                                    <button
                                                        type="button"
                                                        disabled={cooldown > 0 || reqForm.processing}
                                                        onClick={() =>
                                                            reqForm.post('/panitia/lupa-sandi/request', {
                                                                preserveScroll: true,
                                                            })
                                                        }
                                                        className="cursor-pointer text-[12px] font-semibold text-[#01a9ac] hover:underline disabled:cursor-not-allowed disabled:text-[var(--text-muted)] disabled:no-underline"
                                                    >
                                                        {cooldown > 0 ? `Kirim ulang (${cooldown}d)` : 'Kirim Ulang'}
                                                    </button>
                                                </div>
                                                <NumericInput
                                                    id="admin-reset-otp"
                                                    required
                                                    autoFocus
                                                    exactLength={6}
                                                    autoComplete="one-time-code"
                                                    value={resetForm.data.otp_code}
                                                    onChange={(digits) => resetForm.setData('otp_code', digits)}
                                                    placeholder="000000"
                                                    className={`min-h-[48px] w-full rounded-[6px] border bg-[var(--surface-input)] px-4 py-2 text-center font-mono text-[20px] font-bold tracking-[0.45em] text-[var(--text-heading)] outline-none focus:ring-3 ${
                                                        resetForm.errors.otp_code
                                                            ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                            : 'border-[var(--border-input)] focus:border-[#0ac282] focus:ring-[#0ac282]/15'
                                                    }`}
                                                />
                                            </div>

                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <div>
                                                    <div className="mb-1.5 flex items-center justify-between gap-2">
                                                        <label
                                                            htmlFor="admin-reset-pass"
                                                            className="block text-[13px] font-semibold text-[var(--text-heading)]"
                                                        >
                                                            Kata Sandi Baru
                                                        </label>
                                                        {capsLockOn && (
                                                            <span className="rounded bg-[#fe9365]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#c95d2c] dark:text-[#feb798]">
                                                                Caps Lock
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="relative">
                                                        <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                        <input
                                                            id="admin-reset-pass"
                                                            type={showPassword ? 'text' : 'password'}
                                                            required
                                                            autoComplete="new-password"
                                                            value={resetForm.data.password}
                                                            onChange={(e) =>
                                                                resetForm.setData('password', e.target.value)
                                                            }
                                                            onKeyDown={handlePasswordKeyEvent}
                                                            onKeyUp={handlePasswordKeyEvent}
                                                            onBlur={() => setCapsLockOn(false)}
                                                            placeholder="Minimal 8 karakter"
                                                            className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-input)] bg-[var(--surface-input)] py-2 pr-10 pl-9 text-[13.5px] outline-none focus:border-[#01a9ac] focus:ring-3 focus:ring-[#01a9ac]/15"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowPassword((prev) => !prev)}
                                                            aria-label={
                                                                showPassword
                                                                    ? 'Sembunyikan kata sandi'
                                                                    : 'Lihat kata sandi'
                                                            }
                                                            className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] hover:text-[#01a9ac]"
                                                        >
                                                            {showPassword ? (
                                                                <EyeOff className="h-4 w-4" />
                                                            ) : (
                                                                <Eye className="h-4 w-4" />
                                                            )}
                                                        </button>
                                                    </div>
                                                </div>

                                                <div>
                                                    <label
                                                        htmlFor="admin-reset-pass-conf"
                                                        className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                                    >
                                                        Ulangi Kata Sandi
                                                    </label>
                                                    <div className="relative">
                                                        <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                        <input
                                                            id="admin-reset-pass-conf"
                                                            type={showPassword ? 'text' : 'password'}
                                                            required
                                                            autoComplete="new-password"
                                                            value={resetForm.data.password_confirmation}
                                                            onChange={(e) =>
                                                                resetForm.setData(
                                                                    'password_confirmation',
                                                                    e.target.value,
                                                                )
                                                            }
                                                            placeholder="Ulangi sandi baru"
                                                            className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-input)] bg-[var(--surface-input)] py-2 pr-3 pl-9 text-[13.5px] outline-none focus:border-[#01a9ac] focus:ring-3 focus:ring-[#01a9ac]/15"
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            <button
                                                type="submit"
                                                disabled={resetForm.processing || resetForm.data.otp_code.length !== 6}
                                                className="mt-2 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-gradient-to-r from-[#0ac282] to-[#079966] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(10,194,130,0.5)] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-65"
                                            >
                                                {resetForm.processing ? (
                                                    <>
                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                        <span>Menyimpan Kata Sandi Baru...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <ShieldCheck className="h-4 w-4" />
                                                        <span>Simpan Kata Sandi Baru</span>
                                                    </>
                                                )}
                                            </button>
                                        </form>
                                    )}
                                </>
                            )}
                        </div>

                        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] bg-[var(--surface-card-footer)] px-6 py-3.5 text-[11.5px] text-[var(--text-muted)] sm:px-8 lg:px-10">
                            <span className="inline-flex items-center gap-1.5">
                                <ShieldCheck className="h-3.5 w-3.5 text-[#0ac282]" />
                                <span>Pemulihan Terisolasi & Terproteksi</span>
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
