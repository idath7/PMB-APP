import { Head, Link, router, usePage } from '@inertiajs/react';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from 'chart.js';
import {
    ArrowRight,
    CalendarRange,
    ClipboardCheck,
    FileSpreadsheet,
    GraduationCap,
    History,
    LayoutDashboard,
    UserCheck,
} from 'lucide-react';
import { useMemo } from 'react';
import { Bar } from 'react-chartjs-2';
import { AdmintyCard } from '../../components/adminty/AdmintyCard';
import { KpiCard } from '../../components/adminty/KpiCard';
import { PageHeader } from '../../components/adminty/PageHeader';
import { CustomSelect } from '../../components/ui/CustomSelect';
import type { SelectOption } from '../../components/ui/CustomSelect';
import { formatRelativeVisitedAt, useSyncedLastViewState } from '../../hooks/useLastViewQuery';
import { usePermission } from '../../hooks/usePermission';
import { useDateFormat } from '../../lib/datetime';
import type { SharedProps } from '../../types/spmb';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

interface DashboardStats {
    total_applicants: number;
    pending_verifications: number;
    verified_applicants: number;
    accepted_applicants: number;
    reregistered_applicants: number;
    total_quota: number;
    remaining_quota: number;
    total_majors: number;
    total_tracks: number;
}

interface AcademicYearInfo {
    id: number;
    name: string;
}

interface WaveInfo {
    id: number;
    name: string;
    registration_start_date: string;
    registration_end_date: string;
    announcement_date: string | null;
    status: string;
}

interface MajorBreakdownItem {
    id: number;
    code: string;
    name: string;
    total_quota: number;
    applicants_count: number;
    verified_count: number;
    accepted_count: number;
    reregistered_count: number;
}

interface TrackBreakdownItem {
    id: number;
    code: string;
    name: string;
    applicants_count: number;
}

interface RecentRegistrationItem {
    id: number;
    registration_number: string;
    full_name: string;
    previous_school_name: string | null;
    track_name: string;
    primary_major: string;
    status: string;
    submitted_at: string | null;
}

interface SchoolDetail {
    school_name: string;
    school_level: string;
    npsn: string | null;
    payment_module_enabled: boolean;
}

interface WaveFilterOption {
    id: number;
    name: string;
    academic_year_name: string;
    status: string;
}

interface DashboardProps {
    stats: DashboardStats;
    activeYear: AcademicYearInfo | null;
    waves: WaveInfo[];
    availableWaves?: WaveFilterOption[];
    activeScope?: 'active_year' | 'all' | 'wave';
    selectedWaveId?: number | null;
    scopeLabel?: string;
    majorBreakdown: MajorBreakdownItem[];
    trackBreakdown: TrackBreakdownItem[];
    recentRegistrations: RecentRegistrationItem[];
    schoolDetail: SchoolDetail;
    updatedAt: string;
}

const STATUS_BADGE: Record<string, { label: string; bg: string }> = {
    pending_payment: { label: 'Menunggu Bayar', bg: '#fe9365' },
    submitted: { label: 'Antre Verifikasi', bg: '#01a9ac' },
    under_review: { label: 'Diperiksa', bg: '#2dcee3' },
    revision_required: { label: 'Perlu Revisi', bg: '#fe5d70' },
    verified: { label: 'Terverifikasi', bg: '#0ac282' },
    accepted: { label: 'Diterima', bg: '#0ac282' },
    reregistered: { label: 'Daftar Ulang Sah', bg: '#0ac282' },
    rejected: { label: 'Tidak Lolos', bg: '#fe5d70' },
};

const TRACK_BAR_COLORS = ['#01a9ac', '#0ac282', '#fe9365', '#fe5d70', '#2dcee3'];

export default function Dashboard({
    stats,
    activeYear,
    waves,
    availableWaves = [],
    activeScope = 'active_year',
    selectedWaveId = null,
    scopeLabel,
    majorBreakdown,
    trackBreakdown,
    recentRegistrations,
    schoolDetail,
    updatedAt,
}: DashboardProps) {
    const page = usePage<SharedProps>();
    const { can } = usePermission();
    const { formatTime, formatDateRange } = useDateFormat();
    const syncedLastView = useSyncedLastViewState(
        page.props.lastViewUrl,
        page.props.lastWorkingView,
        page.props.recentViews,
    );
    const resumeTarget =
        syncedLastView.lastWorkingView && syncedLastView.lastWorkingView.url !== page.url
            ? syncedLastView.lastWorkingView
            : null;

    const scopeValue =
        activeScope === 'wave' && selectedWaveId
            ? `wave:${selectedWaveId}`
            : activeScope === 'all'
              ? 'all'
              : 'active_year';

    const scopeOptions = useMemo<SelectOption[]>(() => {
        const opts: SelectOption[] = [];
        if (activeYear) {
            opts.push({
                value: 'active_year',
                label: `Tahun Ajaran Aktif (${activeYear.name})`,
                description: 'Gabungan seluruh gelombang pada tahun aktif',
            });
        }
        opts.push({
            value: 'all',
            label: 'Semua Tahun Ajaran',
            description: 'Tampilkan seluruh data lintas tahun ajaran',
        });
        for (const w of availableWaves) {
            opts.push({
                value: `wave:${w.id}`,
                label: w.academic_year_name ? `${w.name} (${w.academic_year_name})` : w.name,
                description: w.status === 'open' ? 'Gelombang sedang dibuka' : 'Filter khusus gelombang ini',
            });
        }
        return opts;
    }, [activeYear, availableWaves]);

    function handleScopeChange(nextValue: string) {
        if (nextValue === 'all') {
            router.get('/admin', { scope: 'all' }, { preserveState: true, preserveScroll: true, replace: true });
            return;
        }
        if (nextValue.startsWith('wave:')) {
            const wid = Number(nextValue.slice(5));
            if (Number.isFinite(wid) && wid > 0) {
                router.get('/admin', { wave_id: wid }, { preserveState: true, preserveScroll: true, replace: true });
                return;
            }
        }
        router.get('/admin', {}, { preserveState: true, preserveScroll: true, replace: true });
    }

    const shortTime = formatTime(updatedAt, updatedAt.slice(11, 16));
    const quotaFillPercent =
        stats.total_quota > 0
            ? Math.min(100, Math.round(((stats.total_quota - stats.remaining_quota) / stats.total_quota) * 100))
            : 0;
    const applicantInterestPercent =
        stats.total_quota > 0 ? Math.min(999, Math.round((stats.total_applicants / stats.total_quota) * 100)) : 0;

    const chartData = {
        labels: majorBreakdown.map((item) => item.code),
        datasets: [
            {
                label: 'Daya Tampung',
                data: majorBreakdown.map((item) => item.total_quota),
                backgroundColor: '#2dcee3',
                hoverBackgroundColor: '#19a7ba',
                borderRadius: 3,
                maxBarThickness: 24,
            },
            {
                label: 'Peminat (Pilihan 1)',
                data: majorBreakdown.map((item) => item.applicants_count),
                backgroundColor: '#01a9ac',
                hoverBackgroundColor: '#018e91',
                borderRadius: 3,
                maxBarThickness: 24,
            },
            {
                label: 'Terverifikasi',
                data: majorBreakdown.map((item) => item.verified_count),
                backgroundColor: '#fe9365',
                hoverBackgroundColor: '#fe6828',
                borderRadius: 3,
                maxBarThickness: 24,
            },
            {
                label: 'Diterima',
                data: majorBreakdown.map((item) => item.accepted_count),
                backgroundColor: '#0ac282',
                hoverBackgroundColor: '#07885b',
                borderRadius: 3,
                maxBarThickness: 24,
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'top' as const,
                labels: {
                    color: '#919aa3',
                    font: { family: 'Open Sans', size: 12 },
                },
            },
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { color: '#919aa3', font: { family: 'Open Sans', size: 12 } },
            },
            y: {
                beginAtZero: true,
                grid: { color: 'rgba(145, 154, 163, 0.15)' },
                ticks: { color: '#919aa3', precision: 0 },
            },
        },
    };

    const maxTrackCount = Math.max(1, ...trackBreakdown.map((t) => t.applicants_count));

    return (
        <>
            <Head title={`Dashboard — ${schoolDetail.school_name}`} />
            <PageHeader
                title="Dashboard Penerimaan Murid Baru"
                description={`${schoolDetail.school_name}${scopeLabel ? ` · ${scopeLabel}` : activeYear ? ` · Tahun Ajaran ${activeYear.name}` : ''}`}
                icon={<LayoutDashboard className="h-6 w-6" />}
                iconBgClass="bg-[#01a9ac]"
                breadcrumbs={[{ label: 'Dashboard' }]}
                actions={
                    <div className="w-full sm:w-[270px]">
                        <CustomSelect
                            id="dashboard-scope-filter"
                            size="sm"
                            value={scopeValue}
                            onChange={handleScopeChange}
                            options={scopeOptions}
                            ariaLabel="Cakupan data dashboard"
                            searchable={scopeOptions.length > 6}
                        />
                    </div>
                }
            />

            {/* Strip Ringkas: Lanjutkan Halaman Kerja Terakhir */}
            {resumeTarget && (
                <div
                    className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-[#01a9ac]/25 bg-[var(--surface-card)] px-4 py-3"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#01a9ac]/12 text-[#01a9ac]">
                            <History className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                                <span className="font-semibold text-[#01a9ac]">Lanjutkan Terakhir Dilihat</span>
                                <span>·</span>
                                <span>{formatRelativeVisitedAt(resumeTarget.visited_at)}</span>
                            </div>
                            <div className="truncate text-[13px] font-bold text-[var(--text-heading)]">
                                {resumeTarget.label}
                            </div>
                        </div>
                    </div>
                    <Link
                        href={resumeTarget.url}
                        className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#018e91]"
                    >
                        <span>Lanjutkan</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                </div>
            )}

            {/* Clean Install Quick-Start Banner (tampil hanya saat belum ada Tahun Ajaran, Jurusan & Jalur) */}
            {!activeYear && stats.total_majors === 0 && stats.total_tracks === 0 && (
                <div
                    className="mb-[24px] overflow-hidden rounded-[6px] border border-[#01a9ac]/30 bg-[var(--surface-card)]"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="h-1 w-full bg-gradient-to-r from-[#01a9ac] via-[#2dcee3] to-[#0ac282]" />
                    <div className="p-5 sm:p-6">
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h4 className="m-0 text-[15px] font-bold text-[var(--text-heading)]">
                                    Siapkan Data Penerimaan Murid Baru
                                </h4>
                                <p className="mt-1 mb-0 text-[13px] text-[var(--text-muted)]">
                                    Sistem siap digunakan dalam keadaan bersih. Lengkapi 4 langkah berikut sebelum
                                    membuka pendaftaran untuk calon murid:
                                </p>
                            </div>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            {can('academic.manage') && (
                                <Link
                                    href="/admin/academic"
                                    className="group flex items-start justify-between gap-3 rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5 transition-colors hover:border-[#01a9ac]"
                                >
                                    <div className="min-w-0">
                                        <div className="text-[11px] font-bold tracking-wider text-[#01a9ac] uppercase">
                                            Langkah 1
                                        </div>
                                        <div className="mt-0.5 text-[13.5px] font-semibold text-[var(--text-heading)]">
                                            Tahun Ajaran & Gelombang
                                        </div>
                                        <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                                            Buat tahun ajaran aktif dan jadwal buka pendaftaran.
                                        </div>
                                    </div>
                                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[#01a9ac]" />
                                </Link>
                            )}

                            {can('majors.manage') && (
                                <Link
                                    href="/admin/majors"
                                    className="group flex items-start justify-between gap-3 rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5 transition-colors hover:border-[#01a9ac]"
                                >
                                    <div className="min-w-0">
                                        <div className="text-[11px] font-bold tracking-wider text-[#0ac282] uppercase">
                                            Langkah 2
                                        </div>
                                        <div className="mt-0.5 text-[13.5px] font-semibold text-[var(--text-heading)]">
                                            Jurusan / Program
                                        </div>
                                        <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                                            Tambahkan jurusan atau peminatan beserta kuotanya.
                                        </div>
                                    </div>
                                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[#0ac282]" />
                                </Link>
                            )}

                            {can('tracks.manage') && (
                                <Link
                                    href="/admin/tracks"
                                    className="group flex items-start justify-between gap-3 rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5 transition-colors hover:border-[#01a9ac]"
                                >
                                    <div className="min-w-0">
                                        <div className="text-[11px] font-bold tracking-wider text-[#fe9365] uppercase">
                                            Langkah 3
                                        </div>
                                        <div className="mt-0.5 text-[13.5px] font-semibold text-[var(--text-heading)]">
                                            Jalur & Persyaratan
                                        </div>
                                        <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                                            Atur jalur masuk, syarat berkas, dan matriks kuota.
                                        </div>
                                    </div>
                                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[#fe9365]" />
                                </Link>
                            )}

                            {can('settings.manage') && (
                                <Link
                                    href="/admin/settings"
                                    className="group flex items-start justify-between gap-3 rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5 transition-colors hover:border-[#01a9ac]"
                                >
                                    <div className="min-w-0">
                                        <div className="text-[11px] font-bold tracking-wider text-[#404E67] uppercase dark:text-[#94a3b8]">
                                            Langkah 4
                                        </div>
                                        <div className="mt-0.5 text-[13.5px] font-semibold text-[var(--text-heading)]">
                                            Profil, Logo & Portal
                                        </div>
                                        <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                                            Unggah logo, atur alur penerimaan, dan publikasikan portal.
                                        </div>
                                    </div>
                                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[#01a9ac]" />
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Row 1: 4 Signature Gradient KPI Cards — Fokus Data Calon Murid */}
            <div className="mb-[30px] grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    variant="yellow"
                    value={stats.total_applicants}
                    label="Total Pendaftar"
                    footerText={`Diperbarui pukul ${shortTime}`}
                    bars={[45, 72, 60, 88, 76]}
                />
                <KpiCard
                    variant="pink"
                    value={stats.pending_verifications}
                    label="Menunggu Verifikasi"
                    footerText="Berkas perlu diperiksa"
                    bars={[35, 58, 92, 65, 80]}
                />
                <KpiCard
                    variant="green"
                    value={stats.verified_applicants}
                    label="Terverifikasi & Lolos"
                    footerText={`Diterima: ${stats.accepted_applicants} · Daftar Ulang: ${stats.reregistered_applicants}`}
                    bars={[60, 82, 70, 95, 84]}
                />
                <KpiCard
                    variant="teal"
                    value={stats.remaining_quota}
                    label="Sisa Kuota Tersedia"
                    footerText={`Dari total ${stats.total_quota} kursi`}
                    bars={[50, 68, 74, 62, 94]}
                />
            </div>

            {/* Row 2: Grafik Pendaftar per Jurusan (8-col) + Keterisian Daya Tampung (4-col) */}
            <div className="mb-[30px] grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-8">
                    <AdmintyCard
                        title="Statistik Pendaftar & Daya Tampung per Jurusan"
                        subtitle="Perbandingan kuota kursi, peminat pilihan utama, berkas terverifikasi, dan peserta diterima"
                        expandable
                    >
                        <div className="h-[290px] w-full">
                            <Bar data={chartData} options={chartOptions} />
                        </div>
                    </AdmintyCard>
                </div>

                <div className="xl:col-span-4">
                    <div
                        className="flex h-full flex-col justify-between overflow-hidden rounded-[5px] bg-[var(--surface-card)] text-center"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <div className="px-5 pt-6 pb-4">
                            <h5 className="m-0 text-[14px] font-semibold text-[var(--text-card-title)]">
                                Keterisian Daya Tampung
                            </h5>
                            <p className="mt-1 mb-5 text-[13px] text-[var(--text-muted)]">
                                Rasio kursi terisi dari {stats.total_quota} total kuota
                            </p>

                            <div className="mx-auto flex h-[130px] w-[130px] items-center justify-center rounded-full border-[6px] border-dashed border-[#d6d6d6] border-t-[#fe9365] border-b-transparent">
                                <div className="flex h-[90px] w-[90px] items-center justify-center rounded-full bg-[#fe9365]/75 text-[20px] font-bold text-white">
                                    {quotaFillPercent}%
                                </div>
                            </div>

                            <h6 className="mt-4 mb-1 text-[15px] font-semibold text-[var(--text-heading)]">
                                Minat Pendaftar: {applicantInterestPercent}% Kuota
                            </h6>
                            {can('tracks.manage') && (
                                <Link
                                    href="/admin/quotas"
                                    className="inline-block border-b border-[#fe9365] text-[13px] font-semibold text-[#fe9365] hover:opacity-80"
                                >
                                    Lihat Matriks Kuota
                                </Link>
                            )}

                            <div className="mt-5 grid grid-cols-2 divide-x divide-[var(--border-default)] border-t border-[var(--border-default)] pt-4 text-[13px]">
                                <div>
                                    <div className="text-[var(--text-muted)]">Jurusan Aktif</div>
                                    <div className="font-semibold text-[var(--text-heading)]">
                                        {stats.total_majors} Jurusan
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[var(--text-muted)]">Jalur Seleksi</div>
                                    <div className="font-semibold text-[var(--text-heading)]">
                                        {stats.total_tracks} Jalur
                                    </div>
                                </div>
                            </div>
                        </div>

                        {can('registrations.view') ? (
                            <Link
                                href="/admin/registrations"
                                className="block w-full bg-[#fe9365] py-3.5 text-center text-[14px] font-semibold text-white transition-colors hover:bg-[#fe6828]"
                            >
                                Buka Antrean Verifikasi
                            </Link>
                        ) : (
                            <div className="w-full bg-[#fe9365]/80 py-3.5 text-center text-[13px] font-semibold text-white">
                                Ringkasan SPMB {schoolDetail.school_level}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Row 3: Pendaftar Terbaru (7-col) + Sebaran Jalur & Jadwal Gelombang (5-col) */}
            <div className="mb-[30px] grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-7">
                    <AdmintyCard
                        title="Pendaftar Terbaru"
                        subtitle="Calon murid yang baru mengirimkan formulir pendaftaran"
                        noPadding
                        footer={
                            can('registrations.view') ? (
                                <div className="text-center">
                                    <Link
                                        href="/admin/registrations"
                                        className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#01a9ac] hover:underline"
                                    >
                                        <span>Lihat Seluruh Data Pendaftar</span>
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </Link>
                                </div>
                            ) : undefined
                        }
                    >
                        {recentRegistrations.length === 0 ? (
                            <div className="px-5 py-10 text-center text-[13px] text-[var(--text-muted)]">
                                Belum ada pendaftar yang mengirim formulir pada tahun ajaran ini.
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse text-left text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[var(--border-table)] text-[var(--text-heading)]">
                                            <th className="py-3 pr-3 pl-5 font-semibold">Calon Murid</th>
                                            <th className="px-3 py-3 font-semibold">Jalur & Pilihan</th>
                                            <th className="px-3 py-3 font-semibold">Status</th>
                                            <th className="py-3 pr-5 pl-3 text-right font-semibold">Tindakan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--border-default)]">
                                        {recentRegistrations.map((reg) => {
                                            const badge = STATUS_BADGE[reg.status] ?? {
                                                label: reg.status,
                                                bg: '#404E67',
                                            };
                                            return (
                                                <tr
                                                    key={reg.id}
                                                    className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                                                >
                                                    <td className="py-3.5 pr-3 pl-5">
                                                        <div className="font-semibold text-[var(--text-heading)]">
                                                            {reg.full_name}
                                                        </div>
                                                        <div className="text-[11px] text-[var(--text-muted)]">
                                                            <span className="font-mono text-[#01a9ac]">
                                                                {reg.registration_number}
                                                            </span>
                                                            {reg.previous_school_name
                                                                ? ` · ${reg.previous_school_name}`
                                                                : ''}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3.5">
                                                        <div className="font-medium">{reg.track_name}</div>
                                                        <div className="text-[11px] text-[var(--text-muted)]">
                                                            {reg.primary_major}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3.5">
                                                        <span
                                                            className="inline-block rounded-[4px] px-2 py-0.5 text-[11px] font-semibold text-white"
                                                            style={{ backgroundColor: badge.bg }}
                                                        >
                                                            {badge.label}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 pr-5 pl-3 text-right">
                                                        {can('registrations.view') && (
                                                            <Link
                                                                href={`/admin/registrations/${reg.id}`}
                                                                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#01a9ac] hover:underline"
                                                            >
                                                                <span>Periksa</span>
                                                                <ArrowRight className="h-3.5 w-3.5" />
                                                            </Link>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </AdmintyCard>
                </div>

                <div className="space-y-6 xl:col-span-5">
                    <AdmintyCard
                        title="Sebaran Pendaftar per Jalur"
                        subtitle="Distribusi pendaftar pada setiap jalur penerimaan"
                    >
                        <div className="space-y-4">
                            {trackBreakdown.map((track, idx) => {
                                const widthPct = Math.round((track.applicants_count / maxTrackCount) * 100);
                                const sharePct =
                                    stats.total_applicants > 0
                                        ? Math.round((track.applicants_count / stats.total_applicants) * 100)
                                        : 0;
                                const barColor = TRACK_BAR_COLORS[idx % TRACK_BAR_COLORS.length];
                                return (
                                    <div key={track.id}>
                                        <div className="mb-1.5 flex items-center justify-between text-[13px]">
                                            <span className="font-semibold text-[var(--text-heading)]">
                                                {track.name}
                                            </span>
                                            <span className="text-[12px] text-[var(--text-muted)]">
                                                <strong className="text-[var(--text-heading)]">
                                                    {track.applicants_count}
                                                </strong>{' '}
                                                pendaftar ({sharePct}%)
                                            </span>
                                        </div>
                                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-canvas)]">
                                            <div
                                                className="h-full rounded-full transition-all"
                                                style={{
                                                    width: `${Math.max(track.applicants_count > 0 ? 8 : 0, widthPct)}%`,
                                                    backgroundColor: barColor,
                                                }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </AdmintyCard>

                    <AdmintyCard title="Jadwal Gelombang Pendaftaran" subtitle="Status gelombang tahun ajaran aktif">
                        <div className="space-y-3">
                            {waves.map((wave) => (
                                <div
                                    key={wave.id}
                                    className="flex items-center justify-between gap-3 rounded-[4px] border border-[var(--border-default)] p-3 text-[12px]"
                                >
                                    <div className="flex items-center gap-2.5">
                                        <CalendarRange className="h-4 w-4 shrink-0 text-[#01a9ac]" />
                                        <div>
                                            <div className="font-semibold text-[var(--text-heading)]">{wave.name}</div>
                                            <div className="text-[11px] text-[var(--text-muted)]">
                                                {formatDateRange(
                                                    wave.registration_start_date,
                                                    wave.registration_end_date,
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <span
                                        className={`shrink-0 rounded-[4px] px-2 py-0.5 text-[10px] font-semibold text-white uppercase ${
                                            wave.status === 'open'
                                                ? 'bg-[#0ac282]'
                                                : wave.status === 'announced'
                                                  ? 'bg-[#01a9ac]'
                                                  : 'bg-[#919aa3]'
                                        }`}
                                    >
                                        {wave.status === 'open'
                                            ? 'Dibuka'
                                            : wave.status === 'announced'
                                              ? 'Diumumkan'
                                              : wave.status === 'closed'
                                                ? 'Ditutup'
                                                : 'Draft'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </AdmintyCard>
                </div>
            </div>

            {/* Row 4: 3 Pintasan Cepat Operasional SPMB */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                <Link
                    href={can('registrations.view') ? '/admin/registrations' : '/admin'}
                    className="group relative flex items-center gap-4 overflow-hidden rounded-[5px] bg-[#01a9ac] p-5 text-white"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[5px] bg-white text-[#01a9ac]">
                        <ClipboardCheck className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                        <div className="text-[15px] font-semibold">Verifikasi Berkas</div>
                        <div className="mt-0.5 text-[13px] text-white/90">
                            {stats.pending_verifications} pendaftaran menunggu pemeriksaan
                        </div>
                    </div>
                    <span className="pointer-events-none absolute -right-10 -bottom-10 h-28 w-28 rounded-full bg-white/15 transition-transform duration-300 group-hover:scale-125" />
                </Link>

                <Link
                    href={can('selection.simulate') ? '/admin/selection' : '/admin'}
                    className="group relative flex items-center gap-4 overflow-hidden rounded-[5px] bg-[#0ac282] p-5 text-white"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[5px] bg-white text-[#0ac282]">
                        <GraduationCap className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                        <div className="text-[15px] font-semibold">Seleksi & Perangkingan</div>
                        <div className="mt-0.5 text-[13px] text-white/90">
                            {stats.verified_applicants} peserta siap masuk perangkingan
                        </div>
                    </div>
                    <span className="pointer-events-none absolute -right-10 -bottom-10 h-28 w-28 rounded-full bg-white/15 transition-transform duration-300 group-hover:scale-125" />
                </Link>

                <Link
                    href={
                        can('registrations.export')
                            ? '/admin/reports'
                            : can('reregistrations.manage')
                              ? '/admin/reregistrations'
                              : '/admin'
                    }
                    className="group relative flex items-center gap-4 overflow-hidden rounded-[5px] bg-[#fe5d70] p-5 text-white"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[5px] bg-white text-[#fe5d70]">
                        {can('registrations.export') ? (
                            <FileSpreadsheet className="h-6 w-6" />
                        ) : (
                            <UserCheck className="h-6 w-6" />
                        )}
                    </div>
                    <div className="min-w-0">
                        <div className="text-[15px] font-semibold">Daftar Ulang & Laporan</div>
                        <div className="mt-0.5 text-[13px] text-white/90">
                            {stats.accepted_applicants} diterima · {stats.reregistered_applicants} daftar ulang sah
                        </div>
                    </div>
                    <span className="pointer-events-none absolute -right-10 -bottom-10 h-28 w-28 rounded-full bg-white/15 transition-transform duration-300 group-hover:scale-125" />
                </Link>
            </div>
        </>
    );
}
