import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Award,
    CheckCircle2,
    ClipboardList,
    Download,
    Eye,
    Loader2,
    Printer,
    RotateCcw,
    Search,
    Shield,
    Trash2,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DataPagination } from '../../../components/ui/DataPagination';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';
import { usePermission } from '../../../hooks/usePermission';
import { useDateFormat } from '../../../lib/datetime';
import type { PaginatedData, SharedProps } from '../../../types/spmb';

interface RegistrationListRow {
    id: number;
    registration_number: string | null;
    full_name: string;
    nisn: string | null;
    phone_wa: string | null;
    previous_school_name: string | null;
    status: string;
    input_source?: string;
    wave_id: number;
    wave_name: string;
    track_id: number;
    track_name: string;
    major_choices: string[];
    uploaded_doc_count: number;
    approved_doc_count: number;
    final_score: string | null;
    submitted_at: string | null;
    created_at?: string;
    shared_wa_count?: number;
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

interface RegistrationsIndexProps {
    registrations: PaginatedData<RegistrationListRow>;
    waves: SimpleOption[];
    tracks: SimpleOption[];
    majors?: MajorOption[];
    scopedMajorIds: number[] | null;
    filters: {
        wave_id: number | null;
        track_id: number | null;
        status: string;
        q: string;
        per_page: number;
    };
}

const STATUS_BADGE: Record<string, { label: string; bg: string }> = {
    draft: { label: 'Draft (Belum Lengkap)', bg: '#64748b' },
    pending_payment: { label: 'Menunggu Bayar', bg: '#fe9365' },
    submitted: { label: 'Terkirim', bg: '#01a9ac' },
    under_review: { label: 'Diperiksa', bg: '#2dcee3' },
    revision_required: { label: 'Perlu Revisi', bg: '#fe5d70' },
    verified: { label: 'Terverifikasi', bg: '#01a9ac' },
    accepted: { label: 'Diterima', bg: '#0ac282' },
    reregistered: { label: 'Diterima (Sah DU)', bg: '#07885b' },
    rejected: { label: 'Ditolak', bg: '#fe5d70' },
};

export default function RegistrationsIndex({
    registrations,
    waves,
    tracks,
    majors = [],
    scopedMajorIds,
    filters,
}: RegistrationsIndexProps) {
    const page = usePage<SharedProps>();
    const admissionCfg = page.props.school.admission_config;
    const selectionEnabled = admissionCfg?.selection_module_enabled ?? false;
    const reregistrationEnabled = admissionCfg?.reregistration_module_enabled ?? true;
    const majorSelectionEnabled = admissionCfg?.major_selection_enabled ?? true;
    const strictQuotaEnforcement = admissionCfg?.strict_quota_enforcement ?? false;
    const allowAcceptFromDraft = admissionCfg?.allow_accept_from_draft ?? true;

    const { can } = usePermission();
    const canAccept = can('registrations.verify') || can('selection.finalize');
    const confirm = useConfirm();
    const { formatDateTime } = useDateFormat();

    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [bulkAcceptOpen, setBulkAcceptOpen] = useState(false);

    const bulkAcceptForm = useForm({
        registration_ids: [] as number[],
        accepted_major_id: '',
        admin_note: '',
        allow_over_quota: false,
    });

    async function handleQuickAccept(row: RegistrationListRow) {
        const majorInfo = row.major_choices[0] ? ` (Jurusan: ${row.major_choices[0]})` : '';
        const ok = await confirm({
            title: 'Tetapkan Pendaftar Diterima',
            message: `Tetapkan "${row.full_name}" langsung berstatus Diterima${majorInfo}?`,
            confirmLabel: 'Ya, Terima Pendaftar',
            variant: 'primary',
        });
        if (!ok) return;
        router.post(
            `/admin/registrations/${row.id}/accept`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds((prev) => prev.filter((id) => id !== row.id)),
            },
        );
    }

    function openBulkAcceptModal() {
        if (selectedIds.length === 0) return;
        bulkAcceptForm.setData({
            registration_ids: selectedIds,
            accepted_major_id: '',
            admin_note: '',
            allow_over_quota: false,
        });
        bulkAcceptForm.clearErrors();
        setBulkAcceptOpen(true);
    }

    function submitBulkAccept(e: FormEvent) {
        e.preventDefault();
        router.post(
            '/admin/registrations/bulk-accept',
            {
                registration_ids: selectedIds,
                accepted_major_id: bulkAcceptForm.data.accepted_major_id
                    ? Number(bulkAcceptForm.data.accepted_major_id)
                    : null,
                admin_note: bulkAcceptForm.data.admin_note || null,
                allow_over_quota: bulkAcceptForm.data.allow_over_quota,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setBulkAcceptOpen(false);
                    setSelectedIds([]);
                },
            },
        );
    }

    async function handleDeleteDraft(row: RegistrationListRow) {
        const ok = await confirm({
            title: 'Hapus Draft Pendaftaran',
            message: `Hapus draft pendaftaran "${row.full_name}" dari antrean? Tindakan ini tidak dapat dibatalkan.`,
            confirmLabel: 'Ya, Hapus Draft',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/registrations/${row.id}/draft`, { preserveScroll: true });
    }

    const [waveId, setWaveId] = useState<string>(filters.wave_id ? String(filters.wave_id) : '');
    const [trackId, setTrackId] = useState<string>(filters.track_id ? String(filters.track_id) : '');
    const [status, setStatus] = useState<string>(filters.status || 'all');
    const [q, setQ] = useState<string>(filters.q || '');
    const [perPage, setPerPage] = useState<number>(filters.per_page || registrations.per_page || 25);
    const [loading, setLoading] = useState(false);

    const isFirstSearchMount = useRef(true);
    const rows = registrations.data;

    const selectableRowIds = useMemo(
        () =>
            rows
                .filter(
                    (r) =>
                        r.status !== 'accepted' &&
                        r.status !== 'reregistered' &&
                        (r.status !== 'draft' || allowAcceptFromDraft),
                )
                .map((r) => r.id),
        [rows, allowAcceptFromDraft],
    );

    const allSelectableChecked =
        selectableRowIds.length > 0 && selectableRowIds.every((id) => selectedIds.includes(id));

    function toggleSelectAll() {
        if (allSelectableChecked) {
            setSelectedIds((prev) => prev.filter((id) => !selectableRowIds.includes(id)));
        } else {
            setSelectedIds((prev) => Array.from(new Set([...prev, ...selectableRowIds])));
        }
    }

    function toggleSelectRow(id: number) {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    }

    useEffect(() => {
        setWaveId(filters.wave_id ? String(filters.wave_id) : '');
        setTrackId(filters.track_id ? String(filters.track_id) : '');
        setStatus(filters.status || 'all');
        setQ(filters.q || '');
        setPerPage(filters.per_page || registrations.per_page || 25);
    }, [filters.wave_id, filters.track_id, filters.status, filters.q, filters.per_page, registrations.per_page]);

    function visit(overrides?: {
        wave_id?: string;
        track_id?: string;
        status?: string;
        q?: string;
        per_page?: number;
        page?: number;
    }) {
        const nextWave = overrides?.wave_id ?? waveId;
        const nextTrack = overrides?.track_id ?? trackId;
        const nextStatus = overrides?.status ?? status;
        const nextQ = (overrides?.q ?? q).trim();
        const nextPerPage = overrides?.per_page ?? perPage;
        const nextPage = overrides?.page ?? 1;

        router.get(
            '/admin/registrations',
            {
                wave_id: nextWave || undefined,
                track_id: nextTrack || undefined,
                status: nextStatus !== 'all' ? nextStatus : undefined,
                q: nextQ || undefined,
                per_page: nextPerPage !== 25 ? nextPerPage : undefined,
                page: nextPage > 1 ? nextPage : undefined,
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    }

    // Automatic debounced search (no manual Apply button)
    useEffect(() => {
        if (isFirstSearchMount.current) {
            isFirstSearchMount.current = false;
            return;
        }
        if (q.trim() === (filters.q || '').trim()) {
            return;
        }
        const timer = window.setTimeout(() => {
            visit({ q, page: 1 });
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'Enter') {
            event.preventDefault();
            visit({ q, page: 1 });
        }
    }

    const hasActiveFilter = Boolean(waveId || trackId || (status && status !== 'all') || q.trim());

    function resetFilters() {
        setWaveId('');
        setTrackId('');
        setStatus('all');
        setQ('');
        visit({ wave_id: '', track_id: '', status: 'all', q: '', page: 1 });
    }

    return (
        <>
            <Head title="Data Pendaftar" />
            <PageHeader
                title={selectionEnabled ? 'Data Pendaftar, Verifikasi & Penilaian' : 'Data Pendaftar & Penerimaan'}
                description={
                    selectionEnabled
                        ? 'Periksa berkas, verifikasi kelengkapan, input nilai seleksi, atau tetapkan calon murid diterima.'
                        : 'Pantau seluruh pendaftar, periksa data/berkas, dan tetapkan calon murid diterima secara satuan atau massal.'
                }
                icon={<ClipboardList className="h-6 w-6" />}
                iconBgClass="bg-[#fe9365]"
                breadcrumbs={[{ label: 'Operasional SPMB' }, { label: 'Data Pendaftar' }]}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/admin/accepted"
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-[#0ac282]/40 bg-[#0ac282]/10 px-3 py-2 text-[12.5px] font-semibold text-[#0ac282] transition-colors hover:bg-[#0ac282] hover:text-white"
                        >
                            <Award className="h-4 w-4" />
                            <span>Murid Diterima</span>
                        </Link>
                        <a
                            href="/admin/registrations/blank-form-print"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-[12.5px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                        >
                            <Printer className="h-4 w-4 text-[#01a9ac]" />
                            <span>Cetak Kosongan</span>
                        </a>
                        <a
                            href="/admin/registrations/blank-form.pdf?download=1"
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] bg-[#404E67] px-3 py-2 text-[12.5px] font-semibold text-white hover:opacity-90"
                        >
                            <Download className="h-4 w-4" />
                            <span>PDF Kosongan</span>
                        </a>
                        {can('registrations.create') && (
                            <Link
                                href="/admin/registrations/create"
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                            >
                                <UserPlus className="h-4 w-4" />
                                <span>Input Siswa Manual</span>
                            </Link>
                        )}
                    </div>
                }
            />

            {scopedMajorIds && scopedMajorIds.length > 0 && (
                <div className="mb-5 flex items-center gap-2.5 rounded-[5px] border-l-4 border-[#01a9ac] bg-[var(--surface-card)] px-4 py-3 text-[13px] shadow-sm">
                    <Shield className="h-4 w-4 shrink-0 text-[#01a9ac]" />
                    <span>
                        Mode <strong>Operator Jurusan Terbatas</strong> aktif — hanya menampilkan pendaftar yang memilih
                        jurusan sesuai cakupan role Anda.
                    </span>
                </div>
            )}

            <AdmintyCard
                title={`Daftar Calon Murid (${registrations.total.toLocaleString('id-ID')})`}
                subtitle="Filter berjalan otomatis · Gunakan tombol Terima untuk penetapan cepat atau ceklis beberapa baris untuk Terima Massal"
                topBorder="primary"
                noPadding
            >
                {/* Responsive Auto-Filter Strip (no manual Apply button) */}
                <div className="border-y border-[var(--border-default)] bg-[var(--surface-canvas)]/70 px-4 py-3.5 sm:px-5">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="relative sm:col-span-2 lg:col-span-4">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                            <input
                                type="text"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                onKeyDown={handleSearchKeyDown}
                                placeholder="Cari nama, NISN, No. Daftar, sekolah, WA..."
                                className="min-h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-1.5 pr-14 pl-8 text-[12.5px] outline-none focus:border-[#01a9ac]"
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

                        <div className="lg:col-span-3">
                            <CustomSelect
                                size="sm"
                                value={status}
                                onChange={(next) => {
                                    setStatus(next);
                                    visit({ status: next, page: 1 });
                                }}
                                options={[
                                    { value: 'all', label: 'Semua Status' },
                                    { value: 'accepted_all', label: 'Diterima (Semua)' },
                                    ...(reregistrationEnabled
                                        ? [
                                              { value: 'accepted', label: 'Diterima (Belum Daftar Ulang)' },
                                              { value: 'reregistered', label: 'Diterima & Daftar Ulang Sah' },
                                          ]
                                        : []),
                                    {
                                        value: 'verified',
                                        label: selectionEnabled ? 'Terverifikasi (Siap Seleksi)' : 'Terverifikasi',
                                    },
                                    { value: 'submitted', label: 'Terkirim (Antre)' },
                                    { value: 'under_review', label: 'Sedang Diperiksa' },
                                    { value: 'revision_required', label: 'Perlu Revisi' },
                                    { value: 'pending_payment', label: 'Menunggu Pembayaran' },
                                    { value: 'draft', label: 'Draft (Belum Lengkap)' },
                                    { value: 'rejected', label: 'Ditolak' },
                                ]}
                                ariaLabel="Filter status"
                            />
                        </div>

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

                {canAccept && selectedIds.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0ac282]/30 bg-[#0ac282]/10 px-4 py-2.5 sm:px-5">
                        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--text-heading)]">
                            <CheckCircle2 className="h-4 w-4 text-[#0ac282]" />
                            <span>{selectedIds.length} pendaftar dipilih</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={openBulkAcceptModal}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                            >
                                <Award className="h-3.5 w-3.5" />
                                <span>Terima Terpilih ({selectedIds.length})</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedIds([])}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[#fe5d70]"
                            >
                                <span>Batal Pilih</span>
                            </button>
                        </div>
                    </div>
                )}

                {rows.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-12 text-center text-[var(--text-muted)]">
                        <Search className="mb-2 h-8 w-8 opacity-40" />
                        <p className="m-0 text-[14px] font-semibold">Belum ada data pendaftar yang cocok</p>
                        <p className="mt-1 mb-0 text-[12px]">
                            Pendaftar yang sudah mengirim formulir di portal calon murid akan otomatis muncul di sini.
                        </p>
                    </div>
                ) : (
                    <div className={`overflow-x-auto transition-opacity duration-150 ${loading ? 'opacity-65' : ''}`}>
                        <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
                            <thead>
                                <tr className="border-b border-[var(--border-table)] bg-[var(--surface-canvas)] text-[var(--text-heading)]">
                                    {canAccept && (
                                        <th className="w-10 py-3 pr-1 pl-4 text-center">
                                            <input
                                                type="checkbox"
                                                checked={allSelectableChecked}
                                                disabled={selectableRowIds.length === 0}
                                                onChange={toggleSelectAll}
                                                aria-label="Pilih semua pendaftar yang bisa diterima di halaman ini"
                                                className="h-4 w-4 cursor-pointer accent-[#0ac282]"
                                            />
                                        </th>
                                    )}
                                    <th className={`py-3 pr-3 font-semibold ${canAccept ? 'pl-2' : 'pl-5'}`}>
                                        No. Pendaftaran / Siswa
                                    </th>
                                    <th className="px-3 py-3 font-semibold">Gelombang & Jalur</th>
                                    {majorSelectionEnabled && (
                                        <th className="px-3 py-3 font-semibold">Pilihan Jurusan</th>
                                    )}
                                    <th className="px-3 py-3 text-center font-semibold">Berkas</th>
                                    {selectionEnabled && (
                                        <th className="px-3 py-3 text-center font-semibold">Skor Akhir</th>
                                    )}
                                    <th className="px-3 py-3 font-semibold">Status</th>
                                    <th className="py-3 pr-5 pl-3 text-right font-semibold">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-default)]">
                                {rows.map((row) => {
                                    const badge =
                                        row.status === 'reregistered' && !reregistrationEnabled
                                            ? { label: 'Diterima', bg: '#0ac282' }
                                            : (STATUS_BADGE[row.status] ?? { label: row.status, bg: '#404E67' });
                                    const isAcceptedRow = row.status === 'accepted' || row.status === 'reregistered';
                                    const rowCanAccept =
                                        canAccept && !isAcceptedRow && (row.status !== 'draft' || allowAcceptFromDraft);
                                    const isChecked = selectedIds.includes(row.id);
                                    return (
                                        <tr
                                            key={row.id}
                                            className={`hover:bg-black/[0.02] dark:hover:bg-white/[0.02] ${
                                                isChecked ? 'bg-[#0ac282]/5' : ''
                                            }`}
                                        >
                                            {canAccept && (
                                                <td className="py-3.5 pr-1 pl-4 text-center">
                                                    {rowCanAccept ? (
                                                        <input
                                                            type="checkbox"
                                                            checked={isChecked}
                                                            onChange={() => toggleSelectRow(row.id)}
                                                            aria-label={`Pilih ${row.full_name}`}
                                                            className="h-4 w-4 cursor-pointer accent-[#0ac282]"
                                                        />
                                                    ) : (
                                                        <span className="text-[11px] text-[var(--text-muted)]">—</span>
                                                    )}
                                                </td>
                                            )}
                                            <td className={`py-3.5 pr-3 ${canAccept ? 'pl-2' : 'pl-5'}`}>
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-mono text-[12px] font-bold text-[#01a9ac]">
                                                        {row.registration_number || `#${row.id}`}
                                                    </span>
                                                    {row.input_source === 'admin_manual' && (
                                                        <span className="rounded-[3px] bg-[#404E67]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#404E67] dark:bg-white/15 dark:text-white">
                                                            Input Panitia
                                                        </span>
                                                    )}
                                                    {(row.shared_wa_count ?? 0) > 1 && (
                                                        <span
                                                            title={`Nomor WA ${row.phone_wa ?? ''} dipakai oleh ${row.shared_wa_count} pendaftaran`}
                                                            className="inline-flex items-center gap-1 rounded-[3px] bg-[#01a9ac]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#01a9ac]"
                                                        >
                                                            <Users className="h-2.5 w-2.5" />
                                                            <span>WA Bersama ({row.shared_wa_count})</span>
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="font-semibold text-[var(--text-heading)]">
                                                    {row.full_name}
                                                </div>
                                                <div className="text-[11px] text-[var(--text-muted)]">
                                                    NISN: {row.nisn || '—'} · {row.previous_school_name || '—'}
                                                    {row.submitted_at
                                                        ? ` · ${formatDateTime(row.submitted_at)}`
                                                        : row.created_at
                                                          ? ` · Daftar ${formatDateTime(row.created_at)}`
                                                          : ''}
                                                </div>
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <div className="font-semibold">{row.track_name}</div>
                                                <div className="text-[11px] text-[var(--text-muted)]">
                                                    {row.wave_name}
                                                </div>
                                            </td>
                                            {majorSelectionEnabled && (
                                                <td className="px-3 py-3.5">
                                                    <div className="space-y-0.5 text-[12px]">
                                                        {row.major_choices.length > 0 ? (
                                                            row.major_choices.map((m) => <div key={m}>{m}</div>)
                                                        ) : (
                                                            <span className="text-[var(--text-muted)]">—</span>
                                                        )}
                                                    </div>
                                                </td>
                                            )}
                                            <td className="px-3 py-3.5 text-center">
                                                <span className="rounded-[10px] bg-[#01a9ac]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#01a9ac]">
                                                    {row.approved_doc_count}/{row.uploaded_doc_count} disetujui
                                                </span>
                                            </td>
                                            {selectionEnabled && (
                                                <td className="px-3 py-3.5 text-center font-mono font-bold">
                                                    {row.final_score ? Number(row.final_score).toFixed(2) : '—'}
                                                </td>
                                            )}
                                            <td className="px-3 py-3.5">
                                                <span
                                                    className="inline-block rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold text-white"
                                                    style={{ backgroundColor: badge.bg }}
                                                >
                                                    {badge.label}
                                                </span>
                                            </td>
                                            <td className="py-3.5 pr-5 pl-3 text-right">
                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                    {rowCanAccept && (
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleQuickAccept(row)}
                                                            title="Tetapkan langsung diterima"
                                                            className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#0ac282] px-2.5 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                                                        >
                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                            <span>Terima</span>
                                                        </button>
                                                    )}
                                                    <Link
                                                        href={`/admin/registrations/${row.id}`}
                                                        className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                                                    >
                                                        <Eye className="h-3.5 w-3.5" />
                                                        <span>{selectionEnabled ? 'Periksa & Nilai' : 'Detail'}</span>
                                                    </Link>
                                                    {row.status === 'draft' && can('registrations.verify') && (
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleDeleteDraft(row)}
                                                            title="Hapus Draft"
                                                            aria-label={`Hapus draft ${row.full_name}`}
                                                            className="inline-flex cursor-pointer items-center justify-center rounded-[2px] border border-[#fe5d70]/50 px-2 py-1.5 text-[#fe5d70] transition-colors hover:bg-[#fe5d70] hover:text-white"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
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
                        current_page: registrations.current_page,
                        last_page: registrations.last_page,
                        per_page: perPage,
                        total: registrations.total,
                        from: registrations.from,
                        to: registrations.to,
                    }}
                    loading={loading}
                    itemLabel="pendaftar"
                    onPageChange={(page) => visit({ page })}
                    onPerPageChange={(nextPerPage) => {
                        setPerPage(nextPerPage);
                        visit({ per_page: nextPerPage, page: 1 });
                    }}
                />
            </AdmintyCard>

            <AppModal
                open={bulkAcceptOpen}
                onClose={() => setBulkAcceptOpen(false)}
                title={`Terima ${selectedIds.length} Pendaftar Sekaligus`}
                subtitle="Pendaftar terpilih akan langsung masuk ke daftar Murid Diterima"
                headerIcon={<Award className="h-5 w-5 text-[#0ac282]" />}
                size="md"
            >
                <form onSubmit={submitBulkAccept} noValidate className="space-y-4">
                    {majorSelectionEnabled && majors.length > 0 && (
                        <div>
                            <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]">
                                Jurusan Tujuan (Opsional)
                            </label>
                            <CustomSelect
                                value={bulkAcceptForm.data.accepted_major_id}
                                onChange={(val) => bulkAcceptForm.setData('accepted_major_id', val)}
                                options={[
                                    {
                                        value: '',
                                        label: 'Otomatis ikuti pilihan utama masing-masing pendaftar',
                                    },
                                    ...majors.map((m) => ({ value: String(m.id), label: `${m.code} — ${m.name}` })),
                                ]}
                                ariaLabel="Jurusan tujuan terima massal"
                            />
                        </div>
                    )}

                    <div>
                        <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]">
                            Catatan Panitia (Opsional)
                        </label>
                        <textarea
                            rows={2}
                            maxLength={500}
                            value={bulkAcceptForm.data.admin_note}
                            onChange={(e) => bulkAcceptForm.setData('admin_note', e.target.value)}
                            placeholder="Contoh: Diterima gelombang 1..."
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[12.5px] outline-none focus:border-[#01a9ac]"
                        />
                    </div>

                    {strictQuotaEnforcement && (
                        <ToggleRow
                            size="sm"
                            checked={bulkAcceptForm.data.allow_over_quota}
                            onChange={(val) => bulkAcceptForm.setData('allow_over_quota', val)}
                            label={
                                <span className="text-[12px] text-[var(--text-primary)]">
                                    Izinkan melampaui kuota jurusan jika kapasitas penuh
                                </span>
                            }
                        />
                    )}

                    <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-default)] pt-3">
                        <button
                            type="button"
                            onClick={() => setBulkAcceptOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-90"
                        >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Konfirmasi Terima ({selectedIds.length})</span>
                        </button>
                    </div>
                </form>
            </AppModal>
        </>
    );
}
