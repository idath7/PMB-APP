import { Head, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    Building2,
    CheckCircle2,
    Eye,
    EyeOff,
    KeyRound,
    Layers,
    Loader2,
    Lock,
    Mail,
    Moon,
    ShieldCheck,
    Smartphone,
    Sparkles,
    Sun,
    UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { AdminEngineFooter } from '../../components/adminty/AdminEngineFooter';
import { CustomSelect } from '../../components/ui/CustomSelect';
import type { SelectOption } from '../../components/ui/CustomSelect';
import { NumericInput } from '../../components/ui/NumericInput';
import { useTheme } from '../../hooks/useTheme';
import type { SharedProps } from '../../types/spmb';

interface InitialSetupProps {
    defaultAppName?: string;
    defaultSchoolLevel?: string;
}

const SCHOOL_LEVEL_OPTIONS: SelectOption[] = [
    { value: 'Umum', label: 'Umum / Lembaga', description: 'Cocok untuk segala satuan pendidikan atau lembaga' },
    { value: 'SD', label: 'SD', description: 'Sekolah Dasar' },
    { value: 'MI', label: 'MI', description: 'Madrasah Ibtidaiyah' },
    { value: 'SMP', label: 'SMP', description: 'Sekolah Menengah Pertama' },
    { value: 'MTs', label: 'MTs', description: 'Madrasah Tsanawiyah' },
    { value: 'SMA', label: 'SMA', description: 'Sekolah Menengah Atas' },
    { value: 'MA', label: 'MA', description: 'Madrasah Aliyah' },
    { value: 'SMK', label: 'SMK', description: 'Sekolah Menengah Kejuruan' },
    { value: 'Pesantren', label: 'Pesantren / Pondok', description: 'Pondok Pesantren & Pendidikan Diniyah' },
    { value: 'PKBM', label: 'PKBM / Kesetaraan', description: 'Pusat Kegiatan Belajar Masyarakat' },
];

const SETUP_STEPS = [
    {
        icon: Building2,
        title: 'Identitas Resmi Lembaga',
        description: 'Atur nama sekolah / lembaga serta jenjang yang akan tampil di portal dan dokumen resmi.',
    },
    {
        icon: ShieldCheck,
        title: 'Akun Pengelola Utama',
        description: 'Buat akun Super Admin pertama dengan kata sandi kuat untuk mengelola seluruh sistem.',
    },
    {
        icon: Layers,
        title: 'Mulai dari Data Bersih',
        description:
            'Sistem disiapkan bersih tanpa data contoh agar Anda leluasa menyusun tahun ajaran dan jadwal sendiri.',
    },
] as const;

function evaluatePasswordStrength(password: string): {
    label: string;
    percent: number;
    barClass: string;
    textClass: string;
} {
    if (!password) {
        return { label: '', percent: 0, barClass: 'bg-transparent', textClass: 'text-[var(--text-muted)]' };
    }
    let score = 0;
    if (password.length >= 8) score += 1;
    if (password.length >= 12) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;

    if (password.length < 8 || score <= 1) {
        return { label: 'Lemah', percent: 25, barClass: 'bg-[#fe5d70]', textClass: 'text-[#fe5d70]' };
    }
    if (score === 2) {
        return { label: 'Cukup', percent: 55, barClass: 'bg-[#fe9365]', textClass: 'text-[#e0703b]' };
    }
    if (score === 3 || score === 4) {
        return { label: 'Kuat', percent: 80, barClass: 'bg-[#01a9ac]', textClass: 'text-[#01a9ac]' };
    }
    return { label: 'Sangat Kuat', percent: 100, barClass: 'bg-[#0ac282]', textClass: 'text-[#0ac282]' };
}

export default function InitialAdmin({
    defaultAppName = 'Portal SPMB',
    defaultSchoolLevel = 'Umum',
}: InitialSetupProps) {
    const { appVersion } = usePage<SharedProps>().props;
    const theme = useTheme();
    const [showPassword, setShowPassword] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);

    const form = useForm({
        school_name: '',
        app_name: defaultAppName || 'Portal SPMB',
        school_level: defaultSchoolLevel || 'Umum',
        name: '',
        email: '',
        phone: '',
        password: '',
        password_confirmation: '',
    });

    const strength = useMemo(() => evaluatePasswordStrength(form.data.password), [form.data.password]);

    const firstError =
        form.errors.school_name ||
        form.errors.app_name ||
        form.errors.school_level ||
        form.errors.name ||
        form.errors.email ||
        form.errors.phone ||
        form.errors.password ||
        form.errors.password_confirmation;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        form.post('/setup');
    }

    function handleKeyEvent(event: KeyboardEvent<HTMLInputElement>) {
        setCapsLockOn(event.getModifierState('CapsLock'));
    }

    return (
        <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#edf1f7] text-[var(--text-primary)] transition-colors dark:bg-[#141b27]">
            <Head title={`Pengaturan Awal Super Admin — ${form.data.app_name || 'Portal SPMB'}`} />

            {/* Ambient Offline Atmospheric Background */}
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
                <div className="absolute -top-32 -left-24 h-80 w-80 rounded-full bg-[#01a9ac]/14 blur-3xl dark:bg-[#01a9ac]/18" />
                <div className="absolute right-[-6rem] -bottom-32 h-96 w-96 rounded-full bg-[#0ac282]/14 blur-3xl dark:bg-[#0ac282]/14" />
                <div
                    className="absolute inset-0 opacity-[0.42] dark:opacity-[0.16]"
                    style={{
                        backgroundImage:
                            'linear-gradient(to right, rgba(64, 78, 103, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(64, 78, 103, 0.08) 1px, transparent 1px)',
                        backgroundSize: '36px 36px',
                    }}
                />
            </div>

            {/* Top Controls */}
            <header className="relative z-20 mx-auto flex w-full max-w-[1060px] items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-6 sm:pt-6">
                <span className="inline-flex min-h-[38px] items-center gap-2 rounded-[6px] border border-[#01a9ac]/30 bg-white/85 px-3 py-1.5 text-[12px] font-semibold text-[#017b7e] shadow-xs backdrop-blur-sm dark:border-[#2dcee3]/30 dark:bg-[#222c3e]/85 dark:text-[#5ad9e9]">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>Pengaturan Awal Sistem (1 Kali)</span>
                </span>

                <button
                    type="button"
                    onClick={theme.toggleQuickTheme}
                    aria-label="Ganti Mode Tema"
                    title={theme.resolvedTheme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
                    className="inline-flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-[6px] border border-[#404E67]/15 bg-white/85 text-[#404E67] shadow-xs backdrop-blur-sm transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] dark:border-white/12 dark:bg-[#222c3e]/85 dark:text-[#e2e8f0] dark:hover:border-[#2dcee3]"
                >
                    {theme.resolvedTheme === 'dark' ? (
                        <Moon className="h-4 w-4 text-[#2dcee3]" />
                    ) : (
                        <Sun className="h-4 w-4 text-[#fe9365]" />
                    )}
                </button>
            </header>

            {/* Centered Split Card */}
            <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-4 sm:px-6 sm:py-7">
                <div
                    className="animate-page-enter grid w-full max-w-[1020px] grid-cols-1 overflow-hidden rounded-[12px] border border-[#404E67]/12 bg-[var(--surface-card)] lg:grid-cols-12 dark:border-white/10"
                    style={{
                        boxShadow: '0 22px 55px -16px rgba(24, 34, 52, 0.28), 0 4px 16px rgba(24, 34, 52, 0.08)',
                    }}
                >
                    {/* Left Brand & Guide Column */}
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
                                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-[10px] bg-[#01a9ac] shadow-md ring-2 ring-white/20 sm:h-14 sm:w-14">
                                    <ShieldCheck className="h-6 w-6 text-white" />
                                </div>
                                <div className="min-w-0">
                                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wider uppercase ring-1 ring-white/20">
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#0df3a3]" />
                                        <span>Instalasi Baru</span>
                                    </div>
                                    <h1 className="mt-1.5 mb-0 truncate text-[18px] leading-snug font-bold tracking-tight sm:text-[20px]">
                                        {form.data.app_name.trim() || 'Portal SPMB'}
                                    </h1>
                                </div>
                            </div>

                            <p className="mt-4 mb-0 text-[13px] leading-relaxed text-white/80">
                                Sebelum portal dibuka untuk pendaftar, buat terlebih dahulu{' '}
                                <strong className="text-white">akun Super Admin utama</strong> lembaga Anda.
                            </p>

                            <div className="mt-7 hidden space-y-4 lg:block">
                                {SETUP_STEPS.map(({ icon: Icon, title, description }) => (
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
                                <span>Terkunci Otomatis</span>
                            </div>
                            Halaman pengaturan awal ini otomatis ditutup secara permanen segera setelah akun Super Admin
                            pertama berhasil dibuat.
                        </div>
                    </section>

                    {/* Right Setup Form Column */}
                    <section className="relative flex flex-col justify-between bg-[var(--surface-card)] lg:col-span-7">
                        <div
                            aria-hidden="true"
                            className="h-1 w-full bg-gradient-to-r from-[#01a9ac] via-[#2dcee3] to-[#0ac282]"
                        />

                        <div className="flex-1 p-5 sm:p-8 lg:p-9">
                            <div className="mb-5">
                                <div className="mb-1.5 inline-flex items-center gap-1.5 text-[11.5px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                    <UserCheck className="h-3.5 w-3.5" />
                                    <span>Langkah Pertama</span>
                                </div>
                                <h2 className="m-0 text-[21px] leading-tight font-bold tracking-tight text-[var(--text-heading)] sm:text-[23px]">
                                    Buat Akun Super Admin
                                </h2>
                                <p className="mt-1 mb-0 text-[13px] leading-relaxed text-[var(--text-muted)]">
                                    Lengkapi identitas lembaga dan kredensial pengelola utama. Anda dapat mengubah
                                    pengaturan lainnya kapan saja di Panel Panitia.
                                </p>
                            </div>

                            {firstError && (
                                <div
                                    role="alert"
                                    className="mb-5 flex items-start gap-2.5 rounded-[6px] border border-[#fe5d70]/35 bg-[#fe5d70]/10 px-3.5 py-2.5 text-[13px] text-[#c93448] dark:text-[#ff8a98]"
                                >
                                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span>{firstError}</span>
                                </div>
                            )}

                            <form onSubmit={handleSubmit} noValidate className="space-y-5">
                                {/* Section 1: School / Institution Identity */}
                                <div className="space-y-3.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-canvas)]/60 p-4">
                                    <div className="flex items-center gap-2 text-[12px] font-bold tracking-wide text-[var(--text-heading)] uppercase">
                                        <Building2 className="h-3.5 w-3.5 text-[#01a9ac]" />
                                        <span>1. Identitas Sekolah / Lembaga</span>
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="setup-school-name"
                                            className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Nama Sekolah / Lembaga <span className="text-[#fe5d70]">*</span>
                                        </label>
                                        <input
                                            id="setup-school-name"
                                            type="text"
                                            required
                                            autoFocus
                                            value={form.data.school_name}
                                            onChange={(e) => form.setData('school_name', e.target.value)}
                                            placeholder="Contoh: SMA Harapan Nusantara / Pesantren Al-Hikmah"
                                            className={`min-h-[44px] w-full rounded-[6px] border bg-[var(--surface-input)] px-3.5 py-2 text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                form.errors.school_name
                                                    ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                    : 'border-[var(--border-input)] focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                            }`}
                                        />
                                        {form.errors.school_name && (
                                            <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                {form.errors.school_name}
                                            </p>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                        <div>
                                            <label
                                                htmlFor="setup-school-level"
                                                className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                            >
                                                Jenjang / Kategori
                                            </label>
                                            <CustomSelect
                                                id="setup-school-level"
                                                value={form.data.school_level}
                                                onChange={(val) => form.setData('school_level', val)}
                                                options={SCHOOL_LEVEL_OPTIONS}
                                                ariaLabel="Jenjang atau kategori lembaga"
                                            />
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="setup-app-name"
                                                className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                            >
                                                Nama Aplikasi
                                            </label>
                                            <input
                                                id="setup-app-name"
                                                type="text"
                                                value={form.data.app_name}
                                                onChange={(e) => form.setData('app_name', e.target.value)}
                                                placeholder="Portal SPMB"
                                                className="min-h-[40px] w-full rounded-[6px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3.5 py-2 text-[13.5px] text-[var(--text-primary)] transition-all outline-none focus:border-[#01a9ac] focus:ring-3 focus:ring-[#01a9ac]/15"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Section 2: Super Admin Account */}
                                <div className="space-y-3.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-canvas)]/60 p-4">
                                    <div className="flex items-center gap-2 text-[12px] font-bold tracking-wide text-[var(--text-heading)] uppercase">
                                        <ShieldCheck className="h-3.5 w-3.5 text-[#0ac282]" />
                                        <span>2. Akun Super Admin Utama</span>
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="setup-admin-name"
                                            className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Nama Lengkap <span className="text-[#fe5d70]">*</span>
                                        </label>
                                        <input
                                            id="setup-admin-name"
                                            type="text"
                                            required
                                            autoComplete="name"
                                            value={form.data.name}
                                            onChange={(e) => form.setData('name', e.target.value)}
                                            placeholder="Nama pengelola utama"
                                            className={`min-h-[44px] w-full rounded-[6px] border bg-[var(--surface-input)] px-3.5 py-2 text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                form.errors.name
                                                    ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                    : 'border-[var(--border-input)] focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                            }`}
                                        />
                                        {form.errors.name && (
                                            <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                {form.errors.name}
                                            </p>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                        <div>
                                            <label
                                                htmlFor="setup-admin-email"
                                                className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                            >
                                                Email Login <span className="text-[#fe5d70]">*</span>
                                            </label>
                                            <div className="relative">
                                                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                <input
                                                    id="setup-admin-email"
                                                    type="email"
                                                    required
                                                    autoComplete="email"
                                                    value={form.data.email}
                                                    onChange={(e) => form.setData('email', e.target.value)}
                                                    placeholder="admin@sekolah.sch.id"
                                                    className={`min-h-[44px] w-full rounded-[6px] border bg-[var(--surface-input)] py-2 pr-3.5 pl-10 text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                        form.errors.email
                                                            ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                            : 'border-[var(--border-input)] focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                                    }`}
                                                />
                                            </div>
                                            {form.errors.email && (
                                                <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                    {form.errors.email}
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="setup-admin-phone"
                                                className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                            >
                                                Nomor WhatsApp{' '}
                                                <span className="font-normal text-[var(--text-muted)]">(Opsional)</span>
                                            </label>
                                            <div className="relative">
                                                <Smartphone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                <NumericInput
                                                    id="setup-admin-phone"
                                                    maxLength={15}
                                                    autoComplete="tel"
                                                    value={form.data.phone}
                                                    onChange={(digits) => form.setData('phone', digits)}
                                                    placeholder="0812xxxxxxxx"
                                                    className={`min-h-[44px] w-full rounded-[6px] border bg-[var(--surface-input)] py-2 pr-3.5 pl-10 font-mono text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                        form.errors.phone
                                                            ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                            : 'border-[var(--border-input)] focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                                    }`}
                                                />
                                            </div>
                                            {form.errors.phone && (
                                                <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                    {form.errors.phone}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                        <div>
                                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                                <label
                                                    htmlFor="setup-admin-password"
                                                    className="block text-[13px] font-semibold text-[var(--text-heading)]"
                                                >
                                                    Kata Sandi <span className="text-[#fe5d70]">*</span>
                                                </label>
                                                {capsLockOn && (
                                                    <span className="rounded bg-[#fe9365]/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#c95d2c] dark:text-[#feb798]">
                                                        Caps Lock
                                                    </span>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                <input
                                                    id="setup-admin-password"
                                                    type={showPassword ? 'text' : 'password'}
                                                    required
                                                    autoComplete="new-password"
                                                    value={form.data.password}
                                                    onChange={(e) => form.setData('password', e.target.value)}
                                                    onKeyDown={handleKeyEvent}
                                                    onKeyUp={handleKeyEvent}
                                                    onBlur={() => setCapsLockOn(false)}
                                                    placeholder="Minimal 8 karakter"
                                                    className={`min-h-[44px] w-full rounded-[6px] border bg-[var(--surface-input)] py-2 pr-11 pl-10 text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                        form.errors.password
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
                                                    className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:text-[#01a9ac]"
                                                >
                                                    {showPassword ? (
                                                        <EyeOff className="h-4 w-4" />
                                                    ) : (
                                                        <Eye className="h-4 w-4" />
                                                    )}
                                                </button>
                                            </div>
                                            {form.data.password && (
                                                <div className="mt-1.5 flex items-center gap-2">
                                                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--border-default)]">
                                                        <div
                                                            className={`h-full rounded-full transition-all duration-200 ${strength.barClass}`}
                                                            style={{ width: `${strength.percent}%` }}
                                                        />
                                                    </div>
                                                    <span className={`text-[11px] font-semibold ${strength.textClass}`}>
                                                        {strength.label}
                                                    </span>
                                                </div>
                                            )}
                                            {form.errors.password && (
                                                <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                    {form.errors.password}
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="setup-admin-password-confirm"
                                                className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                            >
                                                Ulangi Kata Sandi <span className="text-[#fe5d70]">*</span>
                                            </label>
                                            <div className="relative">
                                                <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                                <input
                                                    id="setup-admin-password-confirm"
                                                    type={showPassword ? 'text' : 'password'}
                                                    required
                                                    autoComplete="new-password"
                                                    value={form.data.password_confirmation}
                                                    onChange={(e) =>
                                                        form.setData('password_confirmation', e.target.value)
                                                    }
                                                    placeholder="Ketik ulang kata sandi"
                                                    className={`min-h-[44px] w-full rounded-[6px] border bg-[var(--surface-input)] py-2 pr-3.5 pl-10 text-[14px] text-[var(--text-primary)] transition-all outline-none focus:ring-3 ${
                                                        form.errors.password_confirmation
                                                            ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-[#fe5d70]/15'
                                                            : 'border-[var(--border-input)] focus:border-[#01a9ac] focus:ring-[#01a9ac]/15'
                                                    }`}
                                                />
                                            </div>
                                            {form.errors.password_confirmation && (
                                                <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                    {form.errors.password_confirmation}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={form.processing}
                                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-gradient-to-r from-[#01a9ac] to-[#0ac282] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(1,169,172,0.55)] transition-all hover:brightness-105 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-70"
                                >
                                    {form.processing ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            <span>Menyiapkan Akun Super Admin...</span>
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 className="h-4 w-4" />
                                            <span>Simpan & Masuk Panel Administrasi</span>
                                        </>
                                    )}
                                </button>
                            </form>
                        </div>

                        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] bg-[var(--surface-card-footer)] px-5 py-3.5 text-[11.5px] text-[var(--text-muted)] sm:px-8 lg:px-9">
                            <span className="inline-flex items-center gap-1.5">
                                <Lock className="h-3.5 w-3.5 text-[#0ac282]" />
                                <span>Otomatis terkunci setelah akun dibuat</span>
                            </span>
                            <span className="font-medium">
                                {form.data.app_name.trim() || 'Portal SPMB'}
                                {appVersion ? ` · v${appVersion}` : ''}
                            </span>
                        </footer>
                    </section>
                </div>
            </main>

            <AdminEngineFooter
                schoolName={form.data.school_name.trim() || 'Portal SPMB'}
                appName={form.data.app_name.trim() || 'Portal SPMB'}
                variant="auth"
            />
        </div>
    );
}
