import { Head, Link, router, usePage } from '@inertiajs/react';
import { Award, CheckCircle2, GraduationCap, Play, RotateCcw, Search, ShieldCheck, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DataPagination } from '../../../components/ui/DataPagination';
import { useClientPagination } from '../../../hooks/useClientPagination';
import {
    readUrlEnumParam,
    readUrlIntParam,
    readUrlQueryParam,
    useLastViewQuerySync,
} from '../../../hooks/useLastViewQuery';
import { usePermission } from '../../../hooks/usePermission';
import type { SharedProps } from '../../../types/spmb';

interface WaveOption {
    id: number;
    name: string;
    status: string;
}

interface SelectionRunInfo {
    id: number;
    wave_id: number;
    run_type: string;
    status: string;
    summary_json: {
        total_evaluated?: number;
        total_accepted?: number;
        total_reserve?: number;
        total_not_accepted?: number;
    } | null;
    published_at: string | null;
    created_at: string;
}

interface ResultRow {
    id: number;
    registration_id: number;
    registration_number: string | null;
    full_name: string;
    nisn: string | null;
    track_name: string;
    rank_position: number;
    final_score: string;
    assigned_major_code: string | null;
    assigned_major_name: string | null;
    assigned_choice_priority: number | null;
    decision: string;
    notes: string | null;
}

interface SelectionIndexProps {
    waves: WaveOption[];
    selectedWaveId: number | null;
    verifiedCount: number;
    totalWaveQuota: number;
    runs: SelectionRunInfo[];
    selectedRun: SelectionRunInfo | null;
    results: ResultRow[];
}

export default function SelectionIndex({
    waves,
    selectedWaveId,
    verifiedCount,
    totalWaveQuota,
    runs,
    selectedRun,
    results,
}: SelectionIndexProps) {
    const page = usePage<SharedProps>();
    const { can } = usePermission();
    const confirm = useConfirm();
    const [reserveSlots, setReserveSlots] = useState(0);
    const [busy, setBusy] = useState(false);
    const [search, setSearch] = useState(() => readUrlQueryParam('q') ?? '');
    const [decisionFilter, setDecisionFilter] = useState<string>(() =>
        readUrlEnumParam(
            'decision',
            ['all', 'accepted', 'reserve', 'waitlist', 'not_accepted', 'rejected'] as const,
            'all',
        ),
    );

    const filteredResults = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return results.filter((res) => {
            if (decisionFilter !== 'all' && res.decision !== decisionFilter) return false;
            if (!needle) return true;
            return (
                res.full_name.toLowerCase().includes(needle) ||
                (res.registration_number ?? '').toLowerCase().includes(needle) ||
                (res.nisn ?? '').toLowerCase().includes(needle) ||
                res.track_name.toLowerCase().includes(needle) ||
                (res.assigned_major_name ?? '').toLowerCase().includes(needle) ||
                (res.assigned_major_code ?? '').toLowerCase().includes(needle)
            );
        });
    }, [results, search, decisionFilter]);

    const pagination = useClientPagination(filteredResults, 25, {
        initialPage: readUrlIntParam('page', 1, 1),
        initialPerPage: readUrlIntParam('per_page', 25, 10, 200),
    });
    const hasFilter = Boolean(search.trim() || decisionFilter !== 'all');

    useEffect(() => {
        const nextQ = readUrlQueryParam('q') ?? '';
        const nextDecision = readUrlEnumParam(
            'decision',
            ['all', 'accepted', 'reserve', 'waitlist', 'not_accepted', 'rejected'] as const,
            'all',
        );
        const nextPage = readUrlIntParam('page', 1, 1);
        setSearch((prev) => (prev === nextQ ? prev : nextQ));
        setDecisionFilter((prev) => (prev === nextDecision ? prev : nextDecision));
        pagination.setPage(nextPage);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page.url]);

    useLastViewQuerySync({
        decision: decisionFilter === 'all' ? null : decisionFilter,
        q: search.trim() || null,
        page: pagination.meta.current_page > 1 ? pagination.meta.current_page : null,
        per_page: pagination.meta.per_page !== 25 ? pagination.meta.per_page : null,
    });

    async function handleRun(endpoint: '/admin/selection/simulate' | '/admin/selection/finalize') {
        if (!selectedWaveId) return;
        if (endpoint === '/admin/selection/finalize') {
            const ok = await confirm({
                title: 'Finalisasi & Publikasikan Kelulusan',
                message:
                    'Finalisasi akan menetapkan status kelulusan resmi, membuka Daftar Ulang bagi peserta diterima, dan mengubah status gelombang menjadi Diumumkan. Lanjutkan?',
                confirmLabel: 'Ya, Finalisasi Resmi',
                variant: 'warning',
            });
            if (!ok) return;
        }
        setBusy(true);
        router.post(
            endpoint,
            {
                wave_id: selectedWaveId,
                reserve_slots_per_track: reserveSlots,
            },
            {
                preserveScroll: true,
                onFinish: () => setBusy(false),
            },
        );
    }

    return (
        <>
            <Head title="Seleksi & Perangkingan" />
            <PageHeader
                title="Mesin Perangkingan & Publikasi Kelulusan"
                description="Hitung peringkat otomatis berdasarkan bobot jalur, prioritas tie-breaker, matriks kuota jurusan, dan limpahan Pilihan #2."
                icon={<GraduationCap className="h-6 w-6" />}
                iconBgClass="bg-[#0ac282]"
                breadcrumbs={[{ label: 'Operasional SPMB' }, { label: 'Seleksi & Perangkingan' }]}
            />

            <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
                <AdmintyCard title="Kendali Perangkingan Gelombang" topBorder="primary" className="lg:col-span-2">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-[12px] font-semibold">Pilih Gelombang Seleksi</label>
                            <CustomSelect
                                value={selectedWaveId ? String(selectedWaveId) : ''}
                                onChange={(val) => router.get('/admin/selection', { wave_id: val }, { replace: true })}
                                options={waves.map((w) => ({ value: String(w.id), label: `${w.name} (${w.status})` }))}
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[12px] font-semibold">
                                Slot Cadangan per Jalur (Opsional)
                            </label>
                            <input
                                type="number"
                                min={0}
                                max={50}
                                value={reserveSlots}
                                onChange={(e) => setReserveSlots(Number(e.target.value))}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            disabled={busy || !selectedWaveId}
                            onClick={() => handleRun('/admin/selection/simulate')}
                            className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                        >
                            <Play className="h-4 w-4" />
                            <span>Jalankan Simulasi Perangkingan</span>
                        </button>

                        {can('selection.finalize') && (
                            <button
                                type="button"
                                disabled={busy || !selectedWaveId}
                                onClick={() => handleRun('/admin/selection/finalize')}
                                className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#0ac282] px-4 py-2.5 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                            >
                                <ShieldCheck className="h-4 w-4" />
                                <span>Finalisasi & Publikasikan Kelulusan</span>
                            </button>
                        )}
                    </div>
                </AdmintyCard>

                <AdmintyCard title="Ringkasan Gelombang Terpilih" topBorder="success">
                    <div className="space-y-3 text-[13px]">
                        <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                            <span className="text-[var(--text-muted)]">Peserta Siap Seleksi (Verified)</span>
                            <span className="text-[16px] font-bold text-[#01a9ac]">{verifiedCount}</span>
                        </div>
                        <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                            <span className="text-[var(--text-muted)]">Total Kuota Matriks Gelombang</span>
                            <span className="text-[16px] font-bold text-[#0ac282]">{totalWaveQuota}</span>
                        </div>
                        {selectedRun?.summary_json && (
                            <div className="flex items-center justify-between">
                                <span className="text-[var(--text-muted)]">Hasil Run #{selectedRun.id}</span>
                                <span className="font-bold text-[#0ac282]">
                                    {selectedRun.summary_json.total_accepted ?? 0} Diterima ·{' '}
                                    {selectedRun.summary_json.total_reserve ?? 0} Cadangan
                                </span>
                            </div>
                        )}
                    </div>
                </AdmintyCard>
            </div>

            {runs.length > 0 && (
                <div className="mb-4 flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-semibold text-[var(--text-muted)]">Riwayat Eksekusi:</span>
                    {runs.map((run) => {
                        const active = selectedRun?.id === run.id;
                        return (
                            <button
                                key={run.id}
                                type="button"
                                onClick={() =>
                                    router.get(
                                        '/admin/selection',
                                        { wave_id: selectedWaveId, run_id: run.id },
                                        { preserveState: true, replace: true },
                                    )
                                }
                                className={`cursor-pointer rounded-[4px] border px-3 py-1 text-[12px] font-semibold transition-colors ${
                                    active
                                        ? 'border-[#01a9ac] bg-[#01a9ac] text-white'
                                        : 'border-[var(--border-default)] bg-[var(--surface-card)] hover:border-[#01a9ac]'
                                }`}
                            >
                                #{run.id} · {run.run_type === 'final' ? 'FINAL (Publik)' : 'Simulasi'}
                            </button>
                        );
                    })}
                </div>
            )}

            <AdmintyCard
                title={
                    selectedRun
                        ? `Hasil Perangkingan Run #${selectedRun.id} (${selectedRun.run_type === 'final' ? 'FINAL' : 'SIMULASI'}) — ${filteredResults.length} peserta`
                        : 'Hasil Perangkingan'
                }
                subtitle="Diurutkan deterministik: Skor Akhir → Prioritas Tie-Breaker → Waktu Kirim → ID"
                noPadding
            >
                {results.length > 0 && (
                    <div className="border-y border-[var(--border-default)] bg-[var(--surface-canvas)]/70 px-4 py-3 sm:px-5">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                            <div className="relative sm:col-span-6 lg:col-span-7">
                                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => {
                                        setSearch(e.target.value);
                                        pagination.resetPage();
                                    }}
                                    placeholder="Cari nama, NISN, jalur, atau jurusan..."
                                    className="min-h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-1.5 pr-8 pl-8 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearch('');
                                            pagination.resetPage();
                                        }}
                                        aria-label="Hapus kata kunci"
                                        className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[#fe5d70]"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                            <div className="sm:col-span-4 lg:col-span-4">
                                <CustomSelect
                                    size="sm"
                                    value={decisionFilter}
                                    onChange={(val) => {
                                        setDecisionFilter(val);
                                        pagination.resetPage();
                                    }}
                                    options={[
                                        { value: 'all', label: 'Semua Keputusan' },
                                        { value: 'accepted', label: 'Diterima' },
                                        { value: 'reserve', label: 'Cadangan' },
                                        { value: 'not_accepted', label: 'Tidak Lolos' },
                                    ]}
                                    ariaLabel="Filter keputusan seleksi"
                                />
                            </div>
                            <div className="flex items-center sm:col-span-2 lg:col-span-1 sm:justify-end">
                                {hasFilter && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearch('');
                                            setDecisionFilter('all');
                                            pagination.resetPage();
                                        }}
                                        className="inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:border-[#fe5d70] hover:text-[#fe5d70] sm:w-auto"
                                        title="Reset filter"
                                    >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        <span className="sm:hidden">Reset Filter</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {filteredResults.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-12 text-center text-[var(--text-muted)]">
                        <Award className="mb-2 h-8 w-8 opacity-40" />
                        <p className="m-0 text-[14px] font-semibold">
                            {results.length === 0
                                ? 'Belum ada hasil simulasi / seleksi'
                                : 'Tidak ada hasil yang cocok dengan filter'}
                        </p>
                        <p className="mt-1 mb-0 text-[12px]">
                            {results.length === 0
                                ? 'Pastikan pendaftar telah berstatus Terverifikasi lalu klik Jalankan Simulasi Perangkingan.'
                                : 'Ubah kata kunci pencarian atau filter keputusan untuk melihat peserta lain.'}
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                            <thead>
                                <tr className="border-b border-[var(--border-table)] bg-[var(--surface-canvas)] text-[var(--text-heading)]">
                                    <th className="py-3 pr-3 pl-5 font-semibold">Peringkat</th>
                                    <th className="px-3 py-3 font-semibold">Pendaftar</th>
                                    <th className="px-3 py-3 font-semibold">Jalur</th>
                                    <th className="px-3 py-3 text-center font-semibold">Skor Akhir</th>
                                    <th className="px-3 py-3 font-semibold">Penempatan Jurusan</th>
                                    <th className="py-3 pr-5 pl-3 font-semibold">Keputusan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-default)]">
                                {pagination.pageItems.map((res) => (
                                    <tr key={res.id}>
                                        <td className="py-3.5 pr-3 pl-5 font-mono font-bold text-[#01a9ac]">
                                            #{res.rank_position}
                                        </td>
                                        <td className="px-3 py-3.5">
                                            <Link
                                                href={`/admin/registrations/${res.registration_id}`}
                                                className="font-semibold text-[var(--text-heading)] hover:text-[#01a9ac]"
                                            >
                                                {res.full_name}
                                            </Link>
                                            <div className="text-[11px] text-[var(--text-muted)]">
                                                {res.registration_number || `#${res.registration_id}`} · NISN:{' '}
                                                {res.nisn || '—'}
                                            </div>
                                        </td>
                                        <td className="px-3 py-3.5 font-semibold">{res.track_name}</td>
                                        <td className="px-3 py-3.5 text-center font-mono text-[14px] font-bold">
                                            {Number(res.final_score).toFixed(2)}
                                        </td>
                                        <td className="px-3 py-3.5">
                                            {res.assigned_major_code ? (
                                                <div>
                                                    <span className="mr-1.5 rounded bg-[#404E67] px-2 py-0.5 text-[11px] font-bold text-white">
                                                        {res.assigned_major_code}
                                                    </span>
                                                    <span className="font-semibold">{res.assigned_major_name}</span>
                                                    {res.assigned_choice_priority && (
                                                        <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                                                            (Pilihan #{res.assigned_choice_priority})
                                                        </span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-[12px] text-[var(--text-muted)]">
                                                    {res.notes || '—'}
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-3.5 pr-5 pl-3">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold text-white ${
                                                    res.decision === 'accepted'
                                                        ? 'bg-[#0ac282]'
                                                        : res.decision === 'reserve'
                                                          ? 'bg-[#fe9365]'
                                                          : 'bg-[#fe5d70]'
                                                }`}
                                            >
                                                {res.decision === 'accepted' && <CheckCircle2 className="h-3 w-3" />}
                                                <span>
                                                    {res.decision === 'accepted'
                                                        ? 'DITERIMA'
                                                        : res.decision === 'reserve'
                                                          ? 'CADANGAN'
                                                          : 'TIDAK LOLOS'}
                                                </span>
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {results.length > 0 && (
                    <DataPagination
                        meta={pagination.meta}
                        itemLabel="peserta"
                        onPageChange={pagination.setPage}
                        onPerPageChange={pagination.setPerPage}
                    />
                )}
            </AdmintyCard>
        </>
    );
}
