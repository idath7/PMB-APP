import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, Lock, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { AdminEngineFooter } from '../../../components/adminty/AdminEngineFooter';
import { useTheme } from '../../../hooks/useTheme';
import type { SharedProps } from '../../../types/spmb';

export default function ForcePasswordChange() {
    const { school, auth, appVersion } = usePage<SharedProps>().props;
    const theme = useTheme();
    const [showPassword, setShowPassword] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);

    const form = useForm({
        password: '',
        password_confirmation: '',
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        form.post('/admin/ganti-sandi-wajib');
    }

    function handleKeyEvent(event: KeyboardEvent<HTMLInputElement>) {
        setCapsLockOn(event.getModifierState('CapsLock'));
    }

    const logoUrl = school.app_logo_url || school.school_logo_url;
    const topError = form.errors.password || form.errors.password_confirmation;

    return (
        <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#edf1f7] text-[var(--text-primary)] transition-colors dark:bg-[#141b27]">
            <Head title={`Wajib Ganti Kata Sandi — ${school.school_name}`} />

            <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
                <div className="absolute -top-32 -left-24 h-80 w-80 rounded-full bg-[#fe9365]/15 blur-3xl dark:bg-[#fe9365]/14" />
                <div className="absolute right-[-6rem] -bottom-32 h-96 w-96 rounded-full bg-[#01a9ac]/15 blur-3xl dark:bg-[#01a9ac]/16" />
            </div>

            <header className="relative z-20 mx-auto flex w-full max-w-[1000px] items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-6 sm:pt-6">
                <span className="inline-flex items-center gap-2 rounded-[6px] border border-[#fe9365]/35 bg-[#fe9365]/12 px-3 py-1.5 text-[12px] font-semibold text-[#c95d2c] dark:text-[#feb798]">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>Pembaruan Keamanan Wajib</span>
                </span>

                <div className="flex items-center gap-2">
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
                        className="inline-flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-[6px] border border-[#404E67]/15 bg-white/85 text-[#404E67] shadow-xs backdrop-blur-sm transition-colors hover:border-[#01a9ac] disabled:opacity-60 dark:border-white/12 dark:bg-[#222c3e]/85 dark:text-[#e2e8f0]"
                    >
                        {theme.resolvedTheme === 'dark' ? (
                            <Moon className="h-4 w-4 text-[#2dcee3]" />
                        ) : (
                            <Sun className="h-4 w-4 text-[#fe9365]" />
                        )}
                    </button>

                    <Link
                        href="/admin/logout"
                        method="post"
                        as="button"
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[#fe5d70]/35 bg-[#fe5d70]/10 px-3 py-1.5 text-[12px] font-semibold text-[#c93448] transition-colors hover:bg-[#fe5d70] hover:text-white dark:text-[#ff8a98]"
                    >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Keluar</span>
                    </Link>
                </div>
            </header>

            <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-5 sm:px-6 sm:py-8">
                <div
                    className="animate-page-enter grid w-full max-w-[900px] grid-cols-1 overflow-hidden rounded-[12px] border border-[#404E67]/12 bg-[var(--surface-card)] lg:grid-cols-12 dark:border-white/10"
                    style={{
                        boxShadow: '0 22px 55px -16px rgba(24, 34, 52, 0.28), 0 4px 16px rgba(24, 34, 52, 0.08)',
                    }}
                >
                    <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#2b364a] via-[#374660] to-[#0b686e] p-6 text-white sm:p-8 lg:col-span-5">
                        <div className="relative z-10">
                            <div className="flex items-center gap-3.5">
                                {logoUrl ? (
                                    <div className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white p-1.5 shadow-md">
                                        <img
                                            src={logoUrl}
                                            alt={school.school_name}
                                            className="h-full w-full object-contain"
                                        />
                                    </div>
                                ) : (
                                    <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-[10px] bg-[#01a9ac] shadow-md">
                                        <ShieldCheck className="h-6 w-6 text-white" />
                                    </div>
                                )}
                                <div className="min-w-0">
                                    <div className="truncate text-[16px] font-bold">{school.school_name}</div>
                                    <div className="truncate text-[12px] text-white/75">
                                        {auth.user?.name ?? 'Akun Panitia'}
                                        {auth.user?.nip ? ` · NIP ${auth.user.nip}` : ''}
                                    </div>
                                </div>
                            </div>

                            <div className="mt-7 hidden space-y-2.5 text-[13px] leading-relaxed text-white/82 lg:block">
                                <div className="font-semibold text-white">Mengapa ini wajib?</div>
                                <p className="m-0">
                                    Akun Anda baru dibuat atau baru saja direset ke kata sandi default. Buat kata sandi
                                    pribadi yang kuat agar seluruh menu Panel Administrasi dapat langsung digunakan.
                                </p>
                            </div>
                        </div>

                        <div className="relative z-10 mt-6 hidden rounded-[8px] border border-white/15 bg-black/20 p-3.5 text-[11.5px] leading-relaxed text-white/80 lg:block">
                            Gunakan minimal <strong>8 karakter</strong> dengan kombinasi huruf & angka, dan jangan
                            gunakan kembali <code>12345678</code>.
                        </div>
                    </section>

                    <section className="relative flex flex-col justify-between bg-[var(--surface-card)] lg:col-span-7">
                        <div
                            aria-hidden="true"
                            className="h-1 w-full bg-gradient-to-r from-[#fe9365] via-[#01a9ac] to-[#0ac282]"
                        />

                        <div className="flex-1 p-6 sm:p-8 lg:p-10">
                            <h1 className="m-0 text-[22px] font-bold tracking-tight text-[var(--text-heading)] sm:text-[24px]">
                                Ganti Kata Sandi Default
                            </h1>
                            <p className="mt-1.5 mb-5 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                                Halo <strong>{auth.user?.name}</strong>, silakan tetapkan kata sandi baru sebelum masuk
                                ke Panel Administrasi SPMB.
                            </p>

                            {topError && (
                                <div
                                    role="alert"
                                    className="mb-5 flex items-start gap-2.5 rounded-[6px] border border-[#fe5d70]/35 bg-[#fe5d70]/10 px-3.5 py-2.5 text-[13px] text-[#c93448] dark:text-[#ff8a98]"
                                >
                                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span>{topError}</span>
                                </div>
                            )}

                            <form onSubmit={handleSubmit} noValidate className="space-y-4">
                                <div>
                                    <div className="mb-1.5 flex items-center justify-between gap-2">
                                        <label
                                            htmlFor="new-admin-pass"
                                            className="block text-[13px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Kata Sandi Baru
                                        </label>
                                        {capsLockOn && (
                                            <span className="rounded bg-[#fe9365]/15 px-2 py-0.5 text-[11px] font-semibold text-[#c95d2c] dark:text-[#feb798]">
                                                Caps Lock Aktif
                                            </span>
                                        )}
                                    </div>
                                    <div className="relative">
                                        <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                        <input
                                            id="new-admin-pass"
                                            type={showPassword ? 'text' : 'password'}
                                            required
                                            autoFocus
                                            autoComplete="new-password"
                                            value={form.data.password}
                                            onChange={(e) => form.setData('password', e.target.value)}
                                            onKeyDown={handleKeyEvent}
                                            onKeyUp={handleKeyEvent}
                                            onBlur={() => setCapsLockOn(false)}
                                            placeholder="Minimal 8 karakter (bukan 12345678)"
                                            className="min-h-[46px] w-full rounded-[6px] border border-[var(--border-input)] bg-[var(--surface-input)] py-2.5 pr-12 pl-10 text-[14px] outline-none focus:border-[#01a9ac] focus:ring-3 focus:ring-[#01a9ac]/15"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                                            className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:text-[#01a9ac]"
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
                                        htmlFor="confirm-admin-pass"
                                        className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                    >
                                        Ulangi Kata Sandi Baru
                                    </label>
                                    <div className="relative">
                                        <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                        <input
                                            id="confirm-admin-pass"
                                            type={showPassword ? 'text' : 'password'}
                                            required
                                            autoComplete="new-password"
                                            value={form.data.password_confirmation}
                                            onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                            placeholder="Ketik ulang kata sandi baru"
                                            className="min-h-[46px] w-full rounded-[6px] border border-[var(--border-input)] bg-[var(--surface-input)] py-2.5 pr-3.5 pl-10 text-[14px] outline-none focus:border-[#01a9ac] focus:ring-3 focus:ring-[#01a9ac]/15"
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={form.processing}
                                    className="mt-2 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-gradient-to-r from-[#0ac282] to-[#079966] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(10,194,130,0.5)] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70"
                                >
                                    {form.processing ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            <span>Menyimpan Kata Sandi...</span>
                                        </>
                                    ) : (
                                        <>
                                            <ShieldCheck className="h-4 w-4" />
                                            <span>Simpan Sandi Baru & Masuk Panel</span>
                                        </>
                                    )}
                                </button>
                            </form>
                        </div>

                        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] bg-[var(--surface-card-footer)] px-6 py-3.5 text-[11.5px] text-[var(--text-muted)] sm:px-8 lg:px-10">
                            <span className="inline-flex items-center gap-1.5">
                                <ShieldCheck className="h-3.5 w-3.5 text-[#0ac282]" />
                                <span>Akses panel dibuka setelah kata sandi diperbarui</span>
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
