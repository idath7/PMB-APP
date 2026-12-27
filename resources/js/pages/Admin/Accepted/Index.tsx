import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Award,
    CheckCircle2,
    Clock,
    Download,
    Eye,
    FileSpreadsheet,
    FileText,
    Loader2,
    RotateCcw,
    Search,
    Shield,
    UserCheck,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { KpiCard } from '../../../components/adminty/KpiCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DataPagination } from '../../../components/ui/DataPagination';
import { usePermission } from '../../../hooks/usePermission';
import { useDateFormat } from '../../../lib/datetime';
import type { PaginatedData, SharedProps } from '../../../types/spmb';

interface AcceptedStats {
    total_accepted: number;
    rereg_verified: number;
    rereg_confirmed: number;
    rereg_pending: number;
}

interface AcceptedStudentRow {
    id: number;
    reregistration_id: number | null;
    registration_number: string | null;
    full_name: string;
    nisn: string | null;
    gender: string | null;
    phone_wa: string | null;
    previous_school_name: string | null;
    wave_name: string;
    track_name: string;
    accepted_major_id: number | null;
    accepted_major_code: string;
    accepted_major_name: string;
    final_score: string | null;
    registration_status: string;
    reregistration_status: string;
    confirmed_at: string | null;
    verified_at: string | null;
}

interface SimpleOption {
    id: number;
    name: string;
}

interface MajorOption {
    id: number;
    code: string;
    name: string;
}

interface AcceptedIndexProps {
    students: PaginatedData<AcceptedStudentRow>;
    stats: AcceptedStats;
    waves: SimpleOption[];
    tracks: SimpleOption[];
    majors: MajorOption[];
    scopedMajorIds: number[] | null;
    filters: {
        wave_id: number | null;
        major_id: number | null;
        track_id: number | null;
        rereg_status: string;
        q: string;
        per_page: number;
    };
}

const REREG_BADGE: Record<string, { label: string; bg: string }> = {
    verified: { label: 'Daftar Ulang Sah', bg: '#07885b' },
    confirmed: { label: 'Menunggu Pengesahan', bg: '#01a9ac' },
    pending: { label: 'Belum Daftar Ulang', bg: '#fe9365' },
    withdrawn: { label: 'Mengundurkan Diri', bg: '#fe5d70' },
};

export default function AcceptedIndex({
    students,
    stats,
    waves,
    tracks,
    majors,
    scopedMajorIds,
    filters,
}: AcceptedIndexProps) {
    const page = usePage<SharedProps>();
    const admissionCfg = page.props.school.admission_config;
    const selectionEnabled = admissionCfg?.selection_module_enabled ?? false;
    const reregistrationEnabled = admissionCfg?.reregistration_module_enabled ?? true;
    const majorSelectionEnabled = admissionCfg?.major_selection_enabled ?? true;

    const { can } = usePermission();
    const { formatDateTime } = useDateFormat();

    const [waveId, setWaveId] = useState<string>(filters.wave_id ? String(filters.wave_id) : '');
    const [majorId, setMajorId] = useState<string>(filters.major_id ? String(filters.major_id) : '');
    const [trackId, setTrackId] = useState<string>(filters.track_id ? String(filters.track_id) : '');
    const [reregStatus, setReregStatus] = useState<string>(filters.rereg_status || 'all');
    const [q, setQ] = useState<string>(filters.q || '');
    const [perPage, setPerPage] = useState<number>(filters.per_page || students.per_page || 25);
    const [loading, setLoading] = useState(false);

    const isFirstSearchMount = useRef(true);
    const rows = students.data;

    useEffect(() => {
        setWaveId(filters.wave_id ? String(filters.wave_id) : '');
        setMajorId(filters.major_id ? String(filters.major_id) : '');
        setTrackId(filters.track_id ? String(filters.track_id) : '');
        setReregStatus(filters.rereg_status || 'all');
        setQ(filters.q || '');
        setPerPage(filters.per_page || students.per_page || 25);
    }, [
        filters.wave_id,
        filters.major_id,
        filters.track_id,
        filters.rereg_status,
        filters.q,
        filters.per_page,
        students.per_page,
    ]);

    function buildQueryParams(overrides?: {
        wave_id?: string;
        major_id?: string;
        track_id?: string;
        rereg_status?: string;
        q?: string;
        per_page?: number;
        page?: number;
    }) {
        const nextWave = overrides?.wave_id ?? waveId;
        const nextMajor = overrides?.major_id ?? majorId;
        const nextTrack = overrides?.track_id ?? trackId;
        const nextRereg = overrides?.rereg_status ?? reregStatus;
        const nextQ = overrides?.q ?? q;
        const nextPerPage = overrides?.per_page ?? perPage;
        const nextPage = overrides?.page;

        const params: Record<string, string | number> = {};
        if (nextWave) params.wave_id = Number(nextWave);
        if (nextMajor) params.major_id = Number(nextMajor);
        if (nextTrack) params.track_id = Number(nextTrack);
        if (nextRereg && nextRereg !== 'all') params.rereg_status = nextRereg;
        if (nextQ.trim()) params.q = nextQ.trim();
        if (nextPerPage !== 25) params.per_page = nextPerPage;
        if (nextPage && nextPage > 1) params.page = nextPage;
        return params;
    }

    function visit(overrides?: Parameters<typeof buildQueryParams>[0]) {
        router.get('/admin/accepted', buildQueryParams(overrides), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });
    }

    useEffect(() => {
        if (isFirstSearchMount.current) {
            isFirstSearchMount.current = false;
            return;
        }
        const timer = window.setTimeout(() => {
            visit({ q, page: 1 });
        }, 320);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
        if (e.key === 'Enter') {
            e.preventDefault();
            visit({ q, page: 1 });
        }
    }

    function resetFilters() {
        setWaveId('');
        setMajorId('');
        setTrackId('');
        setReregStatus('all');
        setQ('');
        visit({ wave_id: '', major_id: '', track_id: '', rereg_status: 'all', q: '', page: 1 });
    }

    const hasActiveFilter = Boolean(waveId || majorId || trackId || (reregStatus && reregStatus !== 'all') || q.trim());

    const exportQueryString = useMemo(() => {
        const sp = new URLSearchParams();
        if (waveId) sp.set('wave_id', waveId);
        if (majorId) sp.set('major_id', majorId);
        if (trackId) sp.set('track_id', trackId);
        if (reregStatus && reregStatus !== 'all') sp.set('rereg_status', reregStatus);
        if (q.trim()) sp.set('q', q.trim());
        const qs = sp.toString();
        return qs ? `?${qs}` : '';
    }, [waveId, majorId, trackId, reregStatus, q]);

    return (
        <>
            <Head title="Murid Diterima" />
            <PageHeader
                title="Daftar Murid Diterima"
                description={
                    reregistrationEnabled
                        ? 'Direktori calon murid yang telah dinyatakan diterima beserta status daftar ulang, cetak SKL, dan ekspor data.'
                        : 'Direktori calon murid yang telah dinyatakan diterima lengkap dengan cetak SKL dan ekspor Excel/PDF.'
                }
                icon={<Award className="h-6 w-6" />}
                iconBgClass="bg-[#0ac282]"
                breadcrumbs={[{ label: 'Operasional SPMB' }, { label: 'Murid Diterima' }]}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {can('registrations.export') && (
                            <>
                                <a
                                    href={`/admin/accepted/export.xlsx${exportQueryString}`}
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3.5 py-2 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
                                >
                                    <FileSpreadsheet className="h-4 w-4" />
                                    <span>Ekspor Excel</span>
                                </a>
                                <a
                                    href={`/admin/accepted/export.pdf${exportQueryString}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] bg-[#404E67] px-3.5 py-2 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
                                >
                                    <Download className="h-4 w-4" />
                                    <span>Cetak / PDF</span>
                                </a>
                            </>
                        )}
                        {reregistrationEnabled && can('reregistrations.manage') && (
                            <Link
                                href="/admin/reregistrations"
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-[12.5px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                            >
                                <UserCheck className="h-4 w-4 text-[#01a9ac]" />
                                <span>Kelola Daftar Ulang</span>
                            </Link>
                        )}
                    </div>
                }
            />

            {scopedMajorIds && scopedMajorIds.length > 0 && (
                <div className="mb-5 flex items-center gap-2.5 rounded-[5px] border-l-4 border-[#0ac282] bg-[var(--surface-card)] px-4 py-3 text-[13px] shadow-sm">
                    <Shield className="h-4 w-4 shrink-0 text-[#0ac282]" />
                    <span>
                        Mode <strong>Cakupan Jurusan Terbatas</strong> aktif — hanya menampilkan murid diterima sesuai
                        jurusan pada role Anda.
                    </span>
                </div>
            )}

            {/* KPI Cards (adapts cleanly when Daftar Ulang module is disabled) */}
            {reregistrationEnabled ? (
                <div className="mb-[26px] grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
                    <KpiCard
                        variant="green"
                        value={stats.total_accepted}
                        label="Total Diterima"
                        footerText="Seluruh murid berstatus diterima"
                        bars={[55, 72, 68, 86, 94]}
                    />
                    <KpiCard
                        variant="teal"
                        value={stats.rereg_verified}
                        label="Daftar Ulang Sah"
                        footerText="Tercatat selesai daftar ulang"
                        bars={[42, 60, 74, 82, 90]}
                    />
                    <KpiCard
                        variant="yellow"
                        value={stats.rereg_confirmed}
                        label="Menunggu Pengesahan DU"
                        footerText="Sudah konfirmasi dari portal siswa"
                        bars={[30, 52, 64, 58, 70]}
                    />
                    <KpiCard
                        variant="pink"
                        value={stats.rereg_pending}
                        label="Belum Daftar Ulang"
                        footerText="Menunggu konfirmasi kesediaan siswa"
                        bars={[48, 40, 62, 54, 46]}
                    />
                </div>
            ) : (
                <div className="mb-[26px] grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <KpiCard
                        variant="green"
                        value={stats.total_accepted}
                        label="Total Murid Diterima"
                        footerText="Seluruh peserta diterima sesuai filter aktif"
                        bars={[55, 72, 68, 86, 94]}
                    />
                </div>
            )}

            <AdmintyCard
                title={`Murid Diterima (${students.total.toLocaleString('id-ID')})`}
                subtitle="Menampilkan seluruh peserta yang telah ditetapkan diterima oleh panitia maupun alur otomatis"
                topBorder="success"
                noPadding
            >
                {/* Responsive Auto-Filter Strip */}
                <div className="border-y border-[var(--border-default)] bg-[var(--surface-canvas)]/70 px-4 py-3.5 sm:px-5">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="relative sm:col-span-2 lg:col-span-3">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                            <input
                                type="text"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                onKeyDown={handleSearchKeyDown}
                                placeholder="Cari nama, NISN, No. Daftar, sekolah..."
                                className="min-h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-1.5 pr-12 pl-8 text-[12.5px] outline-none focus:border-[#01a9ac]"
                            />
                            <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
                                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#01a9ac]" />}
                                {q && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setQ('');
                                            visit({ q: '', page: 1 });
                                        }}
                                        aria-label="Hapus kata kunci"
                                        className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[#fe5d70]"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="lg:col-span-2">
                            <CustomSelect
                                size="sm"
                                value={waveId}
                                onChange={(next) => {
                                    setWaveId(next);
                                    visit({ wave_id: next, page: 1 });
                                }}
                                options={[
                                    { value: '', label: 'Semua Gelombang' },
                                    ...waves.map((w) => ({ value: String(w.id), label: w.name })),
                                ]}
                                ariaLabel="Filter gelombang"
                            />
                        </div>

                        {majorSelectionEnabled && majors.length > 0 && (
                            <div className="lg:col-span-2">
                                <CustomSelect
                                    size="sm"
                                    value={majorId}
                                    onChange={(next) => {
                                        setMajorId(next);
                                        visit({ major_id: next, page: 1 });
                                    }}
                                    options={[
                                        { value: '', label: 'Semua Jurusan' },
                                        ...majors.map((m) => ({ value: String(m.id), label: `${m.code} — ${m.name}` })),
                                    ]}
                                    ariaLabel="Filter jurusan diterima"
                                />
                            </div>
                        )}

                        <div className="lg:col-span-2">
                            <CustomSelect
                                size="sm"
                                value={trackId}
                                onChange={(next) => {
                                    setTrackId(next);
                                    visit({ track_id: next, page: 1 });
                                }}
                                options={[
                                    { value: '', label: 'Semua Jalur' },
                                    ...tracks.map((t) => ({ value: String(t.id), label: t.name })),
                                ]}
                                ariaLabel="Filter jalur"
                            />
                        </div>

                        {reregistrationEnabled && (
                            <div className="lg:col-span-2">
                                <CustomSelect
                                    size="sm"
                                    value={reregStatus}
                                    onChange={(next) => {
                                        setReregStatus(next);
                                        visit({ rereg_status: next, page: 1 });
                                    }}
                                    options={[
                                        { value: 'all', label: 'Semua Status DU' },
                                        { value: 'verified', label: 'Daftar Ulang Sah' },
                                        { value: 'confirmed', label: 'Menunggu Pengesahan' },
                                        { value: 'pending', label: 'Belum Daftar Ulang' },
                                    ]}
                                    ariaLabel="Filter status daftar ulang"
                                />
                            </div>
                        )}

                        <div className="flex items-center sm:col-span-2 lg:col-span-1 lg:justify-end">
                            {hasActiveFilter && (
                                <button
                                    type="button"
                                    onClick={resetFilters}
                                    className="inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] transition-colors hover:border-[#fe5d70] hover:text-[#fe5d70] lg:w-auto"
                                    title="Reset semua filter"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span className="lg:hidden">Reset Filter</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {rows.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-12 text-center text-[var(--text-muted)]">
                        <Award className="mb-2 h-8 w-8 opacity-40" />
                        <p className="m-0 text-[14px] font-semibold">Belum ada murid diterima yang cocok</p>
                        <p className="mt-1 mb-0 max-w-md text-[12px]">
                            Tetapkan peserta diterima langsung dari menu <strong>Data Pendaftar</strong> (tombol{' '}
                            <strong>Terima</strong> satuan/massal) atau saat <strong>Input Siswa Manual</strong>.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                            <thead>
                                <tr className="border-b border-[var(--border-table)] bg-[var(--surface-canvas)] text-[var(--text-heading)]">
                                    <th className="py-3 pr-3 pl-5 font-semibold">No. Daftar</th>
                                    <th className="px-3 py-3 font-semibold">Calon Murid & Asal Sekolah</th>
                                    <th className="px-3 py-3 font-semibold">Gelombang / Jalur</th>
                                    {majorSelectionEnabled && (
                                        <th className="px-3 py-3 font-semibold">Jurusan Diterima</th>
                                    )}
                                    {reregistrationEnabled && (
                                        <th className="px-3 py-3 text-center font-semibold">Status Daftar Ulang</th>
                                    )}
                                    {selectionEnabled && <th className="px-3 py-3 text-center font-semibold">Skor</th>}
                                    <th className="py-3 pr-5 pl-3 text-right font-semibold">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => {
                                    const badge = REREG_BADGE[row.reregistration_status] ?? {
                                        label: row.reregistration_status,
                                        bg: '#404E67',
                                    };
                                    return (
                                        <tr
                                            key={row.id}
                                            className="border-b border-[var(--border-table)] transition-colors hover:bg-[var(--surface-canvas)]/70"
                                        >
                                            <td className="py-3 pr-3 pl-5 align-top">
                                                <div className="font-mono text-[12px] font-bold text-[#01a9ac]">
                                                    {row.registration_number ?? `#${row.id}`}
                                                </div>
                                                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                                    NISN: {row.nisn ?? '—'}
                                                </div>
                                            </td>
                                            <td className="px-3 py-3 align-top">
                                                <div className="font-semibold text-[var(--text-heading)]">
                                                    {row.full_name}
                                                </div>
                                                <div className="text-[11.5px] text-[var(--text-muted)]">
                                                    {row.previous_school_name ?? 'Asal sekolah belum diisi'}
                                                    {row.phone_wa ? ` · WA: ${row.phone_wa}` : ''}
                                                </div>
                                            </td>
                                            <td className="px-3 py-3 align-top text-[12px]">
                                                <div className="font-semibold text-[var(--text-heading)]">
                                                    {row.wave_name}
                                                </div>
                                                <div className="text-[11.5px] text-[var(--text-muted)]">
                                                    {row.track_name}
                                                </div>
                                            </td>
                                            {majorSelectionEnabled && (
                                                <td className="px-3 py-3 align-top">
                                                    <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#0ac282]/15 px-2 py-0.5 text-[11.5px] font-bold text-[#0ac282]">
                                                        <CheckCircle2 className="h-3 w-3" />
                                                        <span>{row.accepted_major_code}</span>
                                                    </span>
                                                    <div className="mt-0.5 text-[12px] text-[var(--text-primary)]">
                                                        {row.accepted_major_name}
                                                    </div>
                                                </td>
                                            )}
                                            {reregistrationEnabled && (
                                                <td className="px-3 py-3 text-center align-top">
                                                    <span
                                                        className="inline-block rounded-[3px] px-2.5 py-0.5 text-[11px] font-semibold text-white"
                                                        style={{ backgroundColor: badge.bg }}
                                                    >
                                                        {badge.label}
                                                    </span>
                                                    {(row.verified_at || row.confirmed_at) && (
                                                        <div className="mt-1 flex items-center justify-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                                                            <Clock className="h-3 w-3" />
                                                            <span>
                                                                {formatDateTime(row.verified_at ?? row.confirmed_at)}
                                                            </span>
                                                        </div>
                                                    )}
                                                </td>
                                            )}
                                            {selectionEnabled && (
                                                <td className="px-3 py-3 text-center align-top font-mono text-[12.5px] font-bold text-[var(--text-heading)]">
                                                    {row.final_score ?? '—'}
                                                </td>
                                            )}
                                            <td className="py-3 pr-5 pl-3 text-right align-top">
                                                <div className="inline-flex flex-wrap justify-end gap-1.5">
                                                    <Link
                                                        href={`/admin/registrations/${row.id}`}
                                                        className="inline-flex items-center gap-1 rounded-[2px] bg-[#01a9ac] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:opacity-90"
                                                    >
                                                        <Eye className="h-3 w-3" />
                                                        <span>Detail</span>
                                                    </Link>
                                                    <a
                                                        href={`/admin/registrations/${row.id}/skl.pdf`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 rounded-[2px] bg-[#0ac282] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:opacity-90"
                                                        title="Unduh / Cetak Surat Keterangan Lulus"
                                                    >
                                                        <Award className="h-3 w-3" />
                                                        <span>SKL</span>
                                                    </a>
                                                    <a
                                                        href={`/admin/registrations/${row.id}/form.pdf`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 py-1 text-[11.5px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                                        title="Unduh Formulir PDF"
                                                    >
                                                        <FileText className="h-3 w-3" />
                                                    </a>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                <DataPagination
                    meta={{
                        current_page: students.current_page,
                        last_page: students.last_page,
                        per_page: perPage,
                        total: students.total,
                        from: students.from,
                        to: students.to,
                    }}
                    loading={loading}
                    itemLabel="murid diterima"
                    onPageChange={(nextPage) => visit({ page: nextPage })}
                    onPerPageChange={(nextPerPage) => {
                        setPerPage(nextPerPage);
                        visit({ per_page: nextPerPage, page: 1 });
                    }}
                />
            </AdmintyCard>
        </>
    );
}
