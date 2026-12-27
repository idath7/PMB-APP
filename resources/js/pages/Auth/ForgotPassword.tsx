import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    CheckCircle2,
    ChevronRight,
    Eye,
    EyeOff,
    KeyRound,
    Lock,
    Moon,
    Search,
    Send,
    ShieldCheck,
    Smartphone,
    Sun,
    Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { PortalCustomFontStyle } from '../../components/portal/PortalCustomFontStyle';
import { WhatsAppIcon, buildWhatsAppUrl } from '../../components/ui/BrandIcons';
import { NumericInput } from '../../components/ui/NumericInput';
import { useTheme } from '../../hooks/useTheme';
import { getPortalTypographyStyle } from '../../lib/portalTheme';
import type { AccountPickerItem, AuthPageContext, SharedProps } from '../../types/spmb';

interface ResetOtpFlash {
    identifier: string;
    masked: string;
    cooldown: number;
}

interface ResetPickerFlash {
    accounts: AccountPickerItem[];
}

interface ForgotPasswordProps {
    authContext?: AuthPageContext;
    prefill?: {
        identifier?: string | null;
    };
}

export default function ForgotPassword({ authContext, prefill }: ForgotPasswordProps) {
    const page = usePage<SharedProps>();
    const { school } = page.props;
    const flashBag = (page as { flash?: Record<string, unknown> }).flash;
    const otpFlash =
        flashBag?.reset_otp_sent && typeof flashBag.reset_otp_sent === 'object'
            ? (flashBag.reset_otp_sent as ResetOtpFlash)
            : undefined;
    const resetPickerFlash =
        flashBag?.reset_account_picker && typeof flashBag.reset_account_picker === 'object'
            ? (flashBag.reset_account_picker as ResetPickerFlash)
            : undefined;
    const theme = useTheme();

    const allowReset =
        (authContext?.form_config?.allow_wa_password_reset ?? true) &&
        (authContext?.openwa_enabled ?? school.openwa_enabled);
    const waHelpHref = buildWhatsAppUrl(
        authContext?.helpdesk_whatsapp,
        `Halo Panitia SPMB ${school.school_name}, saya lupa kata sandi akun pendaftaran SPMB dan mohon bantuan pengaturan ulang sandi.`,
    );

    const [step, setStep] = useState<1 | 2>(otpFlash ? 2 : 1);
    const [maskedPhone, setMaskedPhone] = useState(otpFlash?.masked ?? '');
    const [cooldown, setCooldown] = useState(otpFlash?.cooldown ?? 0);
    const [showPassword, setShowPassword] = useState(false);
    const [pickerAccounts, setPickerAccounts] = useState<AccountPickerItem[] | null>(
        resetPickerFlash?.accounts ?? null,
    );
    const [pickerSearch, setPickerSearch] = useState('');
    const [selectingId, setSelectingId] = useState<number | null>(null);
    const [pickerError, setPickerError] = useState<string | null>(null);

    const reqForm = useForm({
        identifier: otpFlash?.identifier ?? prefill?.identifier ?? '',
    });

    const resetForm = useForm({
        identifier: otpFlash?.identifier ?? prefill?.identifier ?? '',
        otp_code: '',
        password: '',
        password_confirmation: '',
    });

    useEffect(() => {
        if (!resetPickerFlash?.accounts?.length) return;
        setPickerAccounts(resetPickerFlash.accounts);
        setPickerSearch('');
        setPickerError(null);
    }, [resetPickerFlash]);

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

    function handleSelectResetAccount(userId: number) {
        setSelectingId(userId);
        setPickerError(null);
        router.post(
            '/lupa-sandi/select-account',
            { user_id: userId },
            {
                preserveScroll: true,
                onError: (errs) => {
                    const first = errs.user_id || Object.values(errs)[0];
                    setPickerError(typeof first === 'string' ? first : 'Gagal memperbarui kata sandi. Coba ulangi.');
                },
                onFinish: () => setSelectingId(null),
            },
        );
    }

    useEffect(() => {
        if (!otpFlash) return;
        setStep(2);
        setMaskedPhone(otpFlash.masked);
        setCooldown(otpFlash.cooldown || 60);
        reqForm.setData('identifier', otpFlash.identifier);
        resetForm.setData('identifier', otpFlash.identifier);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [otpFlash]);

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
        reqForm.post('/lupa-sandi/request', { preserveScroll: true });
    }

    function handleResetSubmit(event: FormEvent) {
        event.preventDefault();
        resetForm.post('/lupa-sandi/reset', { preserveScroll: true });
    }

    const applyTypo = Boolean(authContext?.portal_typography?.apply_to_auth_pages);
    const typoStyle = applyTypo ? getPortalTypographyStyle(authContext?.portal_typography) : undefined;

    return (
        <div
            className={`min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] ${applyTypo ? 'spmb-portal-scope' : ''}`}
            style={typoStyle}
        >
            {applyTypo && <PortalCustomFontStyle typography={authContext?.portal_typography} />}

            <header className="border-b border-[var(--border-default)] bg-[var(--surface-navbar)]/95 backdrop-blur-md">
                <div className="mx-auto flex h-[58px] max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
                    <Link
                        href="/login"
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1 text-[12px] font-semibold text-[var(--text-heading)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Kembali ke Halaman Masuk</span>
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

            <main className="mx-auto flex max-w-5xl items-center justify-center px-4 py-6 sm:px-6 sm:py-9">
                <div
                    className="animate-page-enter w-full max-w-[520px] overflow-hidden rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)]"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="bg-gradient-to-r from-[#142338] via-[#0e4e5c] to-[#088a78] px-5 py-5 text-white sm:px-6">
                        <span className="inline-flex items-center gap-1.5 rounded-[3px] bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wider uppercase ring-1 ring-white/20">
                            <ShieldCheck className="h-3.5 w-3.5 text-[#0df3a3]" />
                            <span>Pemulihan Akun Calon Murid</span>
                        </span>
                        <h1 className="mt-2 mb-0.5 text-[19px] font-bold">Lupa Kata Sandi?</h1>
                        <p className="m-0 text-[12.5px] text-white/85">
                            Atur ulang kata sandi akun {school.school_name} Anda dengan mudah melalui kode OTP WhatsApp.
                        </p>
                    </div>

                    <div className="space-y-4 p-5 sm:p-6">
                        {!allowReset ? (
                            <div className="rounded-[4px] border border-[#fe9365]/40 border-l-[3px] border-l-[#fe9365] bg-[#fe9365]/10 p-3.5 text-[12.5px]">
                                <div className="font-semibold text-[var(--text-heading)]">
                                    Pemulihan Kata Sandi Dibantu Panitia
                                </div>
                                <p className="mt-1 mb-3 leading-relaxed text-[var(--text-muted)]">
                                    Layanan kode OTP WhatsApp otomatis sedang tidak diaktifkan sekolah. Silakan hubungi
                                    Panitia SPMB dengan menyebutkan <strong>Nama Lengkap</strong>,{' '}
                                    <strong>Asal Sekolah</strong>, dan <strong>Nomor WhatsApp / NISN</strong> Anda agar
                                    panitia dapat mengatur ulang kata sandi akun Anda.
                                </p>
                                {waHelpHref && (
                                    <a
                                        href={waHelpHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                                    >
                                        <WhatsAppIcon className="h-3.5 w-3.5" />
                                        <span>Hubungi Panitia via WhatsApp</span>
                                    </a>
                                )}
                            </div>
                        ) : pickerAccounts && pickerAccounts.length > 1 ? (
                            <div className="space-y-3">
                                <div className="rounded-[4px] border border-[#01a9ac]/35 border-l-[3px] border-l-[#01a9ac] bg-[#01a9ac]/[0.06] px-3.5 py-3">
                                    <div className="flex items-start gap-2.5">
                                        <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                                        <div>
                                            <div className="text-[13px] font-semibold text-[var(--text-heading)]">
                                                Pilih Akun yang Sandinya Ingin Diubah ({pickerAccounts.length})
                                            </div>
                                            <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                                                Kode OTP sudah terverifikasi. Ketuk salah satu nama siswa di bawah untuk
                                                menerapkan kata sandi baru tersebut.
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

                                <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                                    {filteredPickerAccounts.map((acc) => (
                                        <button
                                            key={acc.id}
                                            type="button"
                                            disabled={selectingId !== null}
                                            onClick={() => handleSelectResetAccount(acc.id)}
                                            className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2.5 text-left transition-colors hover:border-[#0ac282] hover:bg-[#0ac282]/[0.05] disabled:opacity-60"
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
                                                </div>
                                            </div>
                                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] bg-[#0ac282]/12 text-[#0ac282]">
                                                <ChevronRight className="h-4 w-4" />
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <>
                                {/* Step indicator */}
                                <div className="grid grid-cols-2 gap-2 text-[12px] font-semibold">
                                    <div
                                        className={`flex items-center gap-2 rounded-[4px] border px-3 py-1.5 ${
                                            step === 1
                                                ? 'border-[#01a9ac] bg-[#01a9ac]/10 text-[#01a9ac]'
                                                : 'border-[#0ac282]/40 bg-[#0ac282]/10 text-[#0ac282]'
                                        }`}
                                    >
                                        {step > 1 ? (
                                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                                        ) : (
                                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#01a9ac] text-[10px] text-white">
                                                1
                                            </span>
                                        )}
                                        <span>Minta Kode OTP</span>
                                    </div>
                                    <div
                                        className={`flex items-center gap-2 rounded-[4px] border px-3 py-1.5 ${
                                            step === 2
                                                ? 'border-[#01a9ac] bg-[#01a9ac]/10 text-[#01a9ac]'
                                                : 'border-[var(--border-default)] text-[var(--text-muted)]'
                                        }`}
                                    >
                                        <span
                                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${
                                                step === 2
                                                    ? 'bg-[#01a9ac] text-white'
                                                    : 'bg-[var(--surface-canvas)] text-[var(--text-muted)]'
                                            }`}
                                        >
                                            2
                                        </span>
                                        <span>Buat Sandi Baru</span>
                                    </div>
                                </div>

                                {/* Step 1 Form */}
                                <form onSubmit={handleRequestCode} noValidate className="space-y-3.5">
                                    <div>
                                        <label
                                            htmlFor="reset-identifier"
                                            className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                        >
                                            Nomor WhatsApp atau NISN Terdaftar <span className="text-[#fe5d70]">*</span>
                                        </label>
                                        <div className="flex flex-col gap-2.5 sm:flex-row">
                                            <div className="flex-1">
                                                <NumericInput
                                                    id="reset-identifier"
                                                    maxLength={15}
                                                    value={reqForm.data.identifier}
                                                    onChange={(val) => {
                                                        reqForm.setData('identifier', val);
                                                        resetForm.setData('identifier', val);
                                                    }}
                                                    placeholder="081234567890 atau 10 digit NISN"
                                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] text-[var(--text-primary)] transition-colors outline-none hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-2 focus:ring-[#01a9ac]/15"
                                                />
                                            </div>
                                            <button
                                                type="submit"
                                                disabled={reqForm.processing || cooldown > 0}
                                                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3.5 py-2 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                                            >
                                                <Send className="h-4 w-4" />
                                                <span>
                                                    {reqForm.processing
                                                        ? 'Mengirim...'
                                                        : cooldown > 0
                                                          ? `Tunggu ${cooldown}d`
                                                          : step === 2
                                                            ? 'Kirim Ulang OTP'
                                                            : 'Kirim Kode OTP'}
                                                </span>
                                            </button>
                                        </div>
                                        {reqForm.errors.identifier && (
                                            <p className="mt-1.5 mb-0 text-[12.5px] font-medium text-[#fe5d70]">
                                                {reqForm.errors.identifier}
                                            </p>
                                        )}
                                    </div>
                                </form>

                                {/* Step 2 Form */}
                                {step === 2 && (
                                    <form
                                        onSubmit={handleResetSubmit}
                                        noValidate
                                        className="space-y-3.5 rounded-[4px] border border-[#01a9ac]/30 border-l-[3px] border-l-[#01a9ac] bg-[#01a9ac]/[0.05] p-3.5 sm:p-4"
                                    >
                                        <div className="flex items-start gap-2.5 text-[12.5px] text-[var(--text-primary)]">
                                            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                                            <span>
                                                Kode pemulihan 6 digit telah dikirim ke WhatsApp{' '}
                                                <strong>{maskedPhone || resetForm.data.identifier}</strong>.
                                            </span>
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="reset-otp"
                                                className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                            >
                                                Kode OTP (6 Digit Angka) <span className="text-[#fe5d70]">*</span>
                                            </label>
                                            <NumericInput
                                                id="reset-otp"
                                                exactLength={6}
                                                showCounter
                                                autoFocus
                                                autoComplete="one-time-code"
                                                value={resetForm.data.otp_code}
                                                onChange={(val) => resetForm.setData('otp_code', val)}
                                                placeholder="______"
                                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-3.5 py-2 font-mono text-[16px] tracking-[0.35em] text-[var(--text-heading)] transition-colors outline-none hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-2 focus:ring-[#01a9ac]/15"
                                            />
                                            {resetForm.errors.otp_code && (
                                                <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                    {resetForm.errors.otp_code}
                                                </p>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                            <div>
                                                <label
                                                    htmlFor="reset-pass"
                                                    className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                                >
                                                    Kata Sandi Baru <span className="text-[#fe5d70]">*</span>
                                                </label>
                                                <div className="relative">
                                                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                    <input
                                                        id="reset-pass"
                                                        type={showPassword ? 'text' : 'password'}
                                                        autoComplete="new-password"
                                                        value={resetForm.data.password}
                                                        onChange={(e) => resetForm.setData('password', e.target.value)}
                                                        placeholder="Min. 8 karakter"
                                                        className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] py-2 pr-10 pl-9 text-[13px] transition-colors outline-none hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-2 focus:ring-[#01a9ac]/15"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowPassword((p) => !p)}
                                                        className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[var(--text-muted)]"
                                                    >
                                                        {showPassword ? (
                                                            <EyeOff className="h-4 w-4" />
                                                        ) : (
                                                            <Eye className="h-4 w-4" />
                                                        )}
                                                    </button>
                                                </div>
                                                {resetForm.errors.password && (
                                                    <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                        {resetForm.errors.password}
                                                    </p>
                                                )}
                                            </div>
                                            <div>
                                                <label
                                                    htmlFor="reset-pass-confirm"
                                                    className="mb-1.5 block text-[13px] font-bold text-[var(--text-heading)]"
                                                >
                                                    Ulangi Sandi Baru <span className="text-[#fe5d70]">*</span>
                                                </label>
                                                <input
                                                    id="reset-pass-confirm"
                                                    type={showPassword ? 'text' : 'password'}
                                                    autoComplete="new-password"
                                                    value={resetForm.data.password_confirmation}
                                                    onChange={(e) =>
                                                        resetForm.setData('password_confirmation', e.target.value)
                                                    }
                                                    placeholder="Ketik ulang sandi"
                                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-3 py-2 text-[13px] transition-colors outline-none hover:border-[#01a9ac]/70 focus:border-[#01a9ac] focus:ring-2 focus:ring-[#01a9ac]/15"
                                                />
                                            </div>
                                        </div>

                                        <button
                                            type="submit"
                                            disabled={resetForm.processing}
                                            className="flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:opacity-65"
                                        >
                                            <KeyRound className="h-4 w-4" />
                                            <span>
                                                {resetForm.processing ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
                                            </span>
                                        </button>
                                    </form>
                                )}
                            </>
                        )}

                        {waHelpHref && allowReset && (
                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4 text-[12.5px]">
                                <span className="text-[var(--text-muted)]">
                                    Nomor WhatsApp berubah atau tidak menerima kode?
                                </span>
                                <a
                                    href={waHelpHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 font-bold text-[#128C7E] hover:underline dark:text-[#25D366]"
                                >
                                    <WhatsAppIcon className="h-4 w-4" />
                                    <span>Minta Bantuan Panitia</span>
                                </a>
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
