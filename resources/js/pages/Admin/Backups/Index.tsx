import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarClock,
    Check,
    Copy,
    Database,
    Download,
    FileArchive,
    HardDrive,
    Loader2,
    Plus,
    RotateCcw,
    Save,
    Search,
    ShieldCheck,
    Terminal,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { KpiCard } from '../../../components/adminty/KpiCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DataPagination } from '../../../components/ui/DataPagination';
import { NumericInput } from '../../../components/ui/NumericInput';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';
import {
    readUrlEnumParam,
    readUrlIntParam,
    readUrlQueryParam,
    useLastViewQuerySync,
} from '../../../hooks/useLastViewQuery';
import { useDateFormat } from '../../../lib/datetime';
import type { SharedProps } from '../../../types/spmb';

interface BackupFileEntry {
    filename: string;
    size_bytes: number;
    modified_epoch: number;
    source: string;
    format: string;
    app_version: string | null;
    tables_count: number | null;
    rows_count: number | null;
    note: string | null;
    can_web_restore: boolean;
    terminal_restore_cmd: string;
}

interface PgToolStatus {
    server_version: string;
    server_major: number | null;
    pg_dump_available: boolean;
    pg_dump_version: string | null;
    psql_available: boolean;
    psql_version: string | null;
    backups_dir_label: string;
}

interface BackupScheduleConfig {
    auto_backup_enabled: boolean;
    schedule_hour: number;
    retention_count: number;
    preferred_engine: string;
    last_auto_backup_at: string | null;
    last_auto_backup_file: string | null;
}

interface BackupsIndexProps {
    backups: BackupFileEntry[];
    totalSizeBytes: number;
    tools: PgToolStatus;
    schedule: BackupScheduleConfig;
    schoolTimezone: string;
    canRestore: boolean;
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => {
    const hh = String(hour).padStart(2, '0');
    return { value: String(hour), label: `${hh}:00` };
});

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const SOURCE_FILTER_OPTIONS = [
    { value: '', label: 'Semua Sumber Arsip' },
    { value: 'manual', label: 'Backup Manual Panel' },
    { value: 'upload', label: 'Unggahan Lokal' },
    { value: 'auto', label: 'Backup Terjadwal Harian' },
    { value: 'preupdate', label: 'Pra-Update Terminal' },
    { value: 'prerestore', label: 'Cadangan Darurat Pra-Restore' },
    { value: 'cli', label: 'Perintah Terminal' },
    { value: 'external', label: 'Arsip Server Lainnya' },
];

function formatBytes(bytes: number): string {
    if (bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sourceBadge(source: string): { label: string; className: string } {
    switch (source) {
        case 'manual':
            return { label: 'Manual Panel', className: 'bg-[#01a9ac]/15 text-[#01a9ac]' };
        case 'upload':
            return { label: 'Unggahan Lokal', className: 'bg-[#2dcee3]/15 text-[#0e9aa7]' };
        case 'auto':
            return { label: 'Otomatis Harian', className: 'bg-[#0ac282]/15 text-[#0ac282]' };
        case 'preupdate':
            return { label: 'Pra-Update', className: 'bg-[#fe9365]/18 text-[#d96935]' };
        case 'prerestore':
            return { label: 'Darurat Pra-Restore', className: 'bg-[#fe5d70]/15 text-[#fe5d70]' };
        case 'cli':
            return { label: 'Terminal', className: 'bg-[#404E67]/15 text-[var(--text-heading)]' };
        default:
            return { label: 'Arsip Server', className: 'bg-[var(--surface-canvas)] text-[var(--text-muted)]' };
    }
}

export default function BackupsIndex({
    backups,
    totalSizeBytes,
    tools,
    schedule,
    schoolTimezone,
    canRestore,
}: BackupsIndexProps) {
    const inertiaPage = usePage<SharedProps>();
    const confirm = useConfirm();
    const { formatDateTime } = useDateFormat();

    const [search, setSearch] = useState(() => readUrlQueryParam('q') ?? '');
    const [sourceFilter, setSourceFilter] = useState<string>(() =>
        readUrlEnumParam('source', ['', 'manual', 'scheduled', 'upload', 'pre_restore'] as const, ''),
    );
    const [page, setPage] = useState(() => readUrlIntParam('page', 1, 1));
    const [perPage, setPerPage] = useState(() => readUrlIntParam('per_page', 10, 5, 100));

    useEffect(() => {
        const nextQ = readUrlQueryParam('q') ?? '';
        const nextSource = readUrlEnumParam(
            'source',
            ['', 'manual', 'scheduled', 'upload', 'pre_restore'] as const,
            '',
        );
        const nextPage = readUrlIntParam('page', 1, 1);
        const nextPerPage = readUrlIntParam('per_page', 10, 5, 100);
        setSearch((prev) => (prev === nextQ ? prev : nextQ));
        setSourceFilter((prev) => (prev === nextSource ? prev : nextSource));
        setPage((prev) => (prev === nextPage ? prev : nextPage));
        setPerPage((prev) => (prev === nextPerPage ? prev : nextPerPage));
    }, [inertiaPage.url]);

    useLastViewQuerySync({
        source: sourceFilter || null,
        q: search.trim() || null,
        page: page > 1 ? page : null,
        per_page: perPage !== 10 ? perPage : null,
    });

    const [restoreTarget, setRestoreTarget] = useState<BackupFileEntry | null>(null);
    const [copiedCmd, setCopiedCmd] = useState(false);

    const [uploadModalOpen, setUploadModalOpen] = useState(false);
    const [uploadMode, setUploadMode] = useState<'archive' | 'restore'>('archive');
    const [dragActive, setDragActive] = useState(false);
    const [localFileError, setLocalFileError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const createForm = useForm({
        note: '',
        engine: 'native',
    });

    const scheduleForm = useForm({
        auto_backup_enabled: schedule.auto_backup_enabled,
        schedule_hour: String(schedule.schedule_hour),
        retention_count: String(schedule.retention_count),
        preferred_engine: schedule.preferred_engine || 'native',
    });

    const restoreForm = useForm({
        confirmation_text: '',
    });

    const uploadForm = useForm<{
        file: File | null;
        note: string;
        confirmation_text: string;
    }>({
        file: null,
        note: '',
        confirmation_text: '',
    });

    const engineOptions = useMemo(() => {
        const opts = [
            {
                value: 'native',
                label: 'Standar Aplikasi (Siap Pulihkan via Web & Terminal)',
            },
        ];
        if (tools.pg_dump_available) {
            opts.push({
                value: 'pg_dump',
                label: 'Salinan Penuh Skema & Data Server',
            });
        }
        return opts;
    }, [tools.pg_dump_available]);

    const filteredBackups = useMemo(() => {
        const q = search.trim().toLowerCase();
        return backups.filter((item) => {
            if (sourceFilter && item.source !== sourceFilter) return false;
            if (!q) return true;
            return (
                item.filename.toLowerCase().includes(q) ||
                (item.note ?? '').toLowerCase().includes(q) ||
                (item.app_version ?? '').toLowerCase().includes(q)
            );
        });
    }, [backups, search, sourceFilter]);

    const totalPages = Math.max(1, Math.ceil(filteredBackups.length / perPage));
    const safePage = Math.min(page, totalPages);
    const pageRows = useMemo(() => {
        const start = (safePage - 1) * perPage;
        return filteredBackups.slice(start, start + perPage);
    }, [filteredBackups, safePage, perPage]);

    const latestBackup = backups[0] ?? null;

    function handleCreateBackup(event: FormEvent) {
        event.preventDefault();
        createForm.post('/admin/backups', {
            preserveScroll: true,
            onSuccess: () => createForm.reset('note'),
        });
    }

    function handleSaveSchedule(event: FormEvent) {
        event.preventDefault();
        scheduleForm.put('/admin/backups/schedule', {
            preserveScroll: true,
        });
    }

    function openRestoreModal(item: BackupFileEntry) {
        setRestoreTarget(item);
        setCopiedCmd(false);
        restoreForm.reset();
        restoreForm.clearErrors();
    }

    function handleConfirmRestore(event: FormEvent) {
        event.preventDefault();
        if (!restoreTarget) return;
        restoreForm.post(`/admin/backups/${encodeURIComponent(restoreTarget.filename)}/restore`, {
            preserveScroll: true,
            onSuccess: () => {
                setRestoreTarget(null);
                restoreForm.reset();
            },
        });
    }

    function openUploadModal(initialMode: 'archive' | 'restore' = 'archive') {
        setUploadMode(initialMode);
        setLocalFileError(null);
        setDragActive(false);
        uploadForm.reset();
        uploadForm.clearErrors();
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        setUploadModalOpen(true);
    }

    function selectUploadFile(file: File | null) {
        setLocalFileError(null);
        uploadForm.clearErrors('file');
        if (!file) {
            uploadForm.setData('file', null);
            return;
        }
        const lower = file.name.trim().toLowerCase();
        if (!lower.endsWith('.sql.gz') && !lower.endsWith('.sql')) {
            setLocalFileError('Format berkas tidak didukung. Pilih berkas backup berekstensi .sql.gz atau .sql.');
            uploadForm.setData('file', null);
            return;
        }
        if (file.size <= 0) {
            setLocalFileError('Berkas yang dipilih kosong.');
            uploadForm.setData('file', null);
            return;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
            setLocalFileError('Ukuran berkas melebihi batas maksimal 50 MB.');
            uploadForm.setData('file', null);
            return;
        }
        uploadForm.setData('file', file);
    }

    function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
        const picked = event.target.files?.[0] ?? null;
        selectUploadFile(picked);
    }

    function handleDrop(event: DragEvent<HTMLDivElement>) {
        event.preventDefault();
        setDragActive(false);
        const dropped = event.dataTransfer.files?.[0] ?? null;
        selectUploadFile(dropped);
    }

    function handleSubmitUpload(event: FormEvent) {
        event.preventDefault();
        if (!uploadForm.data.file) {
            setLocalFileError('Pilih berkas backup (.sql.gz atau .sql) terlebih dahulu.');
            return;
        }
        const endpoint = uploadMode === 'restore' ? '/admin/backups/upload-restore' : '/admin/backups/upload';
        uploadForm.post(endpoint, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setUploadModalOpen(false);
                uploadForm.reset();
                setLocalFileError(null);
            },
        });
    }

    async function handleDeleteBackup(item: BackupFileEntry) {
        const ok = await confirm({
            title: 'Hapus Arsip Backup',
            message: `Hapus berkas "${item.filename}" (${formatBytes(item.size_bytes)}) secara permanen dari server?`,
            confirmLabel: 'Ya, Hapus Arsip',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/backups/${encodeURIComponent(item.filename)}`, {
            preserveScroll: true,
        });
    }

    async function handleCopyTerminalCmd(cmd: string) {
        try {
            await navigator.clipboard.writeText(cmd);
            setCopiedCmd(true);
            window.setTimeout(() => setCopiedCmd(false), 2000);
        } catch {
            // Clipboard may be restricted on plain HTTP LAN
        }
    }

    const inputClass =
        'w-full rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none transition-colors focus:border-[#01a9ac]';
    const labelClass = 'mb-1 block text-[12px] font-semibold text-[var(--text-heading)]';

    return (
        <div className="space-y-6">
            <Head title="Backup & Restore Database" />

            <PageHeader
                title="Backup & Pemulihan Database"
                description="Kelola arsip cadangan data SPMB, unduh salinan aman (.sql.gz), unggah arsip dari komputer lokal, atur jadwal otomatis, dan pulihkan data saat darurat."
                breadcrumbs={[{ label: 'Pengaturan & Akses' }, { label: 'Backup & Restore' }]}
                actions={
                    canRestore ? (
                        <button
                            type="button"
                            onClick={() => openUploadModal('restore')}
                            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91]"
                        >
                            <Upload className="h-4 w-4" />
                            <span>Unggah / Restore Arsip</span>
                        </button>
                    ) : undefined
                }
            />

            {/* 4 KPI Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    value={backups.length}
                    label="Total Arsip Tersimpan"
                    footerText={`Total ruang terpakai: ${formatBytes(totalSizeBytes)}`}
                    variant="teal"
                    bars={[45, 70, 58, 86, 72]}
                />
                <KpiCard
                    value={latestBackup ? formatBytes(latestBackup.size_bytes) : 'Belum Ada'}
                    label="Backup Terbaru"
                    footerText={
                        latestBackup
                            ? formatDateTime(new Date(latestBackup.modified_epoch * 1000).toISOString())
                            : 'Silakan buat backup pertama'
                    }
                    variant="green"
                    bars={[35, 62, 78, 92, 85]}
                />
                <KpiCard
                    value={
                        schedule.auto_backup_enabled
                            ? `${String(schedule.schedule_hour).padStart(2, '0')}:00`
                            : 'Nonaktif'
                    }
                    label="Jadwal Otomatis Harian"
                    footerText={`Retensi simpan ${schedule.retention_count} arsip otomatis`}
                    variant="yellow"
                    bars={[50, 50, 65, 80, 60]}
                />
                <KpiCard
                    value={canRestore ? 'Super Admin' : 'Terbatas'}
                    label="Status Pemulihan Data"
                    footerText={
                        canRestore ? 'Backup darurat otomatis aktif sebelum restore' : 'Restore hanya untuk Super Admin'
                    }
                    variant="pink"
                    bars={[60, 75, 55, 88, 94]}
                />
            </div>

            {/* Action & Schedule Panels */}
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div className="xl:col-span-5">
                    <AdmintyCard
                        title="Buat Backup Manual Sekarang"
                        subtitle="Membuat salinan terkompresi (.sql.gz) yang konsisten tanpa menghentikan layanan pendaftaran."
                    >
                        <form onSubmit={handleCreateBackup} className="space-y-4">
                            <div>
                                <label htmlFor="backup_note" className={labelClass}>
                                    Catatan Backup (Opsional)
                                </label>
                                <input
                                    id="backup_note"
                                    type="text"
                                    maxLength={160}
                                    value={createForm.data.note}
                                    onChange={(e) => createForm.setData('note', e.target.value)}
                                    placeholder="Contoh: Sebelum finalisasi seleksi Gelombang 1"
                                    className={inputClass}
                                />
                                {createForm.errors.note && (
                                    <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">{createForm.errors.note}</p>
                                )}
                            </div>

                            {engineOptions.length > 1 && (
                                <div>
                                    <label className={labelClass}>Format Salinan</label>
                                    <CustomSelect
                                        value={createForm.data.engine}
                                        onChange={(val) => createForm.setData('engine', val)}
                                        options={engineOptions}
                                    />
                                </div>
                            )}

                            <div className="rounded-lg border border-[#01a9ac]/25 bg-[#01a9ac]/6 p-3 text-[12px] leading-relaxed text-[var(--text-muted)]">
                                <div className="flex items-start gap-2">
                                    <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                                    <span>
                                        Seluruh arsip dari panel admin maupun pembaruan terminal server tersimpan dalam
                                        satu folder terpusat agar mudah diunduh dan dipantau.
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-col gap-2 sm:flex-row">
                                <button
                                    type="submit"
                                    disabled={createForm.processing}
                                    className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#01a9ac] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {createForm.processing ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Plus className="h-4 w-4" />
                                    )}
                                    <span>
                                        {createForm.processing ? 'Membuat Arsip Backup...' : 'Buat Backup Sekarang'}
                                    </span>
                                </button>
                                {canRestore && (
                                    <button
                                        type="button"
                                        onClick={() => openUploadModal('archive')}
                                        className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-[2px] border border-[#01a9ac] bg-transparent px-3.5 py-2.5 text-[13px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                                    >
                                        <Upload className="h-4 w-4" />
                                        <span>Unggah Berkas</span>
                                    </button>
                                )}
                            </div>
                        </form>
                    </AdmintyCard>
                </div>

                <div className="xl:col-span-7">
                    <AdmintyCard
                        title="Jadwal Backup Otomatis Harian"
                        subtitle={`Berjalan otomatis melalui penjadwal server mengikuti zona waktu sekolah (${schoolTimezone}).`}
                    >
                        <form onSubmit={handleSaveSchedule} className="space-y-4">
                            <ToggleRow
                                checked={scheduleForm.data.auto_backup_enabled}
                                onChange={(checked) => scheduleForm.setData('auto_backup_enabled', checked)}
                                label="Aktifkan Backup Harian Otomatis"
                                description="Sistem membuat 1 arsip harian secara otomatis dan memangkas arsip otomatis lama sesuai batas retensi."
                            />

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>Jam Eksekusi Harian</label>
                                    <CustomSelect
                                        value={scheduleForm.data.schedule_hour}
                                        onChange={(val) => scheduleForm.setData('schedule_hour', val)}
                                        options={HOUR_OPTIONS}
                                    />
                                    {scheduleForm.errors.schedule_hour && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">
                                            {scheduleForm.errors.schedule_hour}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label htmlFor="retention_count" className={labelClass}>
                                        Simpan Maksimal Arsip Otomatis (3–90)
                                    </label>
                                    <NumericInput
                                        id="retention_count"
                                        maxLength={2}
                                        value={scheduleForm.data.retention_count}
                                        onChange={(val) => scheduleForm.setData('retention_count', val)}
                                        placeholder="14"
                                        className={inputClass}
                                    />
                                    {scheduleForm.errors.retention_count && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">
                                            {scheduleForm.errors.retention_count}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {schedule.last_auto_backup_at && (
                                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3 py-2 text-[12px] text-[var(--text-muted)]">
                                    <CalendarClock className="h-4 w-4 shrink-0 text-[#0ac282]" />
                                    <span>
                                        Backup otomatis terakhir:{' '}
                                        <strong className="text-[var(--text-heading)]">
                                            {schedule.last_auto_backup_file ?? schedule.last_auto_backup_at}
                                        </strong>
                                    </span>
                                </div>
                            )}

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={scheduleForm.processing}
                                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[2px] bg-[#0ac282] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#08a870] disabled:opacity-60"
                                >
                                    <Save className="h-4 w-4" />
                                    <span>{scheduleForm.processing ? 'Menyimpan...' : 'Simpan Jadwal Otomatis'}</span>
                                </button>
                            </div>
                        </form>
                    </AdmintyCard>
                </div>
            </div>

            {/* Backup Archive Table */}
            <AdmintyCard
                title="Daftar Arsip Backup Database"
                subtitle="Unduh arsip ke komputer lokal secara berkala sebagai cadangan di luar server."
                noPadding
            >
                <div className="flex flex-col gap-3 border-b border-[var(--border-default)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <div className="relative flex-1 sm:max-w-xs">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPage(1);
                            }}
                            placeholder="Cari nama berkas atau catatan..."
                            className={`${inputClass} pl-9`}
                        />
                    </div>
                    <div className="w-full sm:w-56">
                        <CustomSelect
                            value={sourceFilter}
                            onChange={(val) => {
                                setSourceFilter(val);
                                setPage(1);
                            }}
                            options={SOURCE_FILTER_OPTIONS}
                        />
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                        <thead>
                            <tr className="border-b border-[var(--border-default)] bg-[var(--surface-canvas)] text-[11.5px] font-bold tracking-wide text-[var(--text-muted)] uppercase">
                                <th className="px-4 py-3 sm:px-5">Nama Berkas &amp; Catatan</th>
                                <th className="px-4 py-3">Sumber</th>
                                <th className="px-4 py-3">Kesiapan Pulih</th>
                                <th className="px-4 py-3">Ukuran</th>
                                <th className="px-4 py-3">Waktu Dibuat</th>
                                <th className="px-4 py-3 text-right sm:px-5">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-default)]">
                            {pageRows.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-5 py-10 text-center text-[var(--text-muted)]">
                                        <Database className="mx-auto mb-2 h-8 w-8 opacity-40" />
                                        <p className="m-0 font-medium">
                                            {backups.length === 0
                                                ? 'Belum ada arsip backup tersimpan. Klik "Buat Backup Sekarang" untuk membuat cadangan pertama.'
                                                : 'Tidak ada arsip backup yang cocok dengan filter pencarian.'}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                pageRows.map((item) => {
                                    const badge = sourceBadge(item.source);
                                    return (
                                        <tr
                                            key={item.filename}
                                            className="transition-colors hover:bg-[var(--surface-canvas)]/65"
                                        >
                                            <td className="px-4 py-3.5 sm:px-5">
                                                <div className="font-mono text-[12.5px] font-semibold text-[var(--text-heading)]">
                                                    {item.filename}
                                                </div>
                                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
                                                    {item.tables_count !== null && item.rows_count !== null && (
                                                        <span>
                                                            {item.tables_count} tabel ·{' '}
                                                            {item.rows_count.toLocaleString('id-ID')} baris
                                                        </span>
                                                    )}
                                                    {item.app_version && <span>· v{item.app_version}</span>}
                                                </div>
                                                {item.note && (
                                                    <div className="mt-1 text-[11.5px] text-[var(--text-primary)]">
                                                        {item.note}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 whitespace-nowrap">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.className}`}
                                                >
                                                    {badge.label}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 whitespace-nowrap">
                                                {item.can_web_restore ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0ac282]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#0ac282]">
                                                        <ShieldCheck className="h-3.5 w-3.5" />
                                                        <span>Web &amp; Terminal</span>
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fe9365]/18 px-2.5 py-0.5 text-[11px] font-bold text-[#d96935]">
                                                        <Terminal className="h-3.5 w-3.5" />
                                                        <span>Terminal Server</span>
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 font-mono text-[12px] whitespace-nowrap text-[var(--text-primary)]">
                                                {formatBytes(item.size_bytes)}
                                            </td>
                                            <td className="px-4 py-3.5 text-[12px] whitespace-nowrap text-[var(--text-muted)]">
                                                {formatDateTime(new Date(item.modified_epoch * 1000).toISOString())}
                                            </td>
                                            <td className="px-4 py-3.5 text-right whitespace-nowrap sm:px-5">
                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                    <a
                                                        href={`/admin/backups/${encodeURIComponent(item.filename)}/download`}
                                                        className="inline-flex h-8 items-center gap-1 rounded-[2px] border border-[#01a9ac]/40 bg-[#01a9ac]/10 px-2.5 text-[12px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                                                        title="Unduh arsip backup"
                                                    >
                                                        <Download className="h-3.5 w-3.5" />
                                                        <span>Unduh</span>
                                                    </a>
                                                    {canRestore && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openRestoreModal(item)}
                                                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe9365]/50 bg-[#fe9365]/12 px-2.5 text-[12px] font-semibold text-[#d96935] transition-colors hover:bg-[#fe9365] hover:text-white"
                                                            title="Pulihkan database dari arsip ini"
                                                        >
                                                            <RotateCcw className="h-3.5 w-3.5" />
                                                            <span>Pulihkan</span>
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleDeleteBackup(item)}
                                                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[2px] border border-[#fe5d70]/40 bg-[#fe5d70]/10 text-[#fe5d70] transition-colors hover:bg-[#fe5d70] hover:text-white"
                                                        title="Hapus arsip backup"
                                                        aria-label={`Hapus ${item.filename}`}
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <DataPagination
                    meta={{
                        current_page: safePage,
                        last_page: totalPages,
                        per_page: perPage,
                        total: filteredBackups.length,
                        from: filteredBackups.length === 0 ? 0 : (safePage - 1) * perPage + 1,
                        to: Math.min(safePage * perPage, filteredBackups.length),
                    }}
                    onPageChange={setPage}
                    onPerPageChange={(next) => {
                        setPerPage(next);
                        setPage(1);
                    }}
                    itemLabel="arsip backup"
                />
            </AdmintyCard>

            {/* Super Admin Upload & Restore Modal */}
            <AppModal
                open={uploadModalOpen}
                onClose={() => {
                    if (!uploadForm.processing) setUploadModalOpen(false);
                }}
                title="Unggah & Pulihkan Arsip Backup"
                size="md"
            >
                <form onSubmit={handleSubmitUpload} noValidate className="space-y-4">
                    {/* Mode Switcher */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <button
                            type="button"
                            disabled={uploadForm.processing}
                            onClick={() => {
                                setUploadMode('archive');
                                uploadForm.clearErrors('confirmation_text');
                            }}
                            className={`flex cursor-pointer flex-col items-start rounded-[4px] border p-3 text-left transition-colors ${
                                uploadMode === 'archive'
                                    ? 'border-[#01a9ac] bg-[#01a9ac]/10 ring-1 ring-[#01a9ac]'
                                    : 'border-[var(--border-default)] bg-[var(--surface-canvas)] hover:border-[#01a9ac]/50'
                            }`}
                        >
                            <div className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--text-heading)]">
                                <Upload className="h-4 w-4 text-[#01a9ac]" />
                                <span>Simpan ke Daftar Arsip</span>
                            </div>
                            <p className="mt-1 mb-0 text-[11.5px] leading-snug text-[var(--text-muted)]">
                                Unggah &amp; validasi berkas tanpa mengubah data aktif. Dapat dipulihkan kapan saja.
                            </p>
                        </button>
                        <button
                            type="button"
                            disabled={uploadForm.processing}
                            onClick={() => {
                                setUploadMode('restore');
                                uploadForm.clearErrors();
                            }}
                            className={`flex cursor-pointer flex-col items-start rounded-[4px] border p-3 text-left transition-colors ${
                                uploadMode === 'restore'
                                    ? 'border-[#fe5d70] bg-[#fe5d70]/10 ring-1 ring-[#fe5d70]'
                                    : 'border-[var(--border-default)] bg-[var(--surface-canvas)] hover:border-[#fe5d70]/50'
                            }`}
                        >
                            <div className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--text-heading)]">
                                <RotateCcw className="h-4 w-4 text-[#fe5d70]" />
                                <span>Unggah &amp; Pulihkan Langsung</span>
                            </div>
                            <p className="mt-1 mb-0 text-[11.5px] leading-snug text-[var(--text-muted)]">
                                Buat cadangan darurat otomatis lalu pulihkan database dalam satu transaksi atomik.
                            </p>
                        </button>
                    </div>

                    {/* Dropzone / File Picker */}
                    <div>
                        <label htmlFor="upload_backup_file" className={labelClass}>
                            Berkas Backup Database (.sql.gz atau .sql, maks. 50 MB)
                        </label>
                        <input
                            ref={fileInputRef}
                            id="upload_backup_file"
                            type="file"
                            accept=".sql,.gz,.sql.gz"
                            onChange={handleFileInputChange}
                            className="sr-only"
                        />
                        <div
                            onDragOver={(e) => {
                                e.preventDefault();
                                setDragActive(true);
                            }}
                            onDragLeave={() => setDragActive(false)}
                            onDrop={handleDrop}
                            onClick={() => {
                                if (!uploadForm.processing) fileInputRef.current?.click();
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                                if ((e.key === 'Enter' || e.key === ' ') && !uploadForm.processing) {
                                    e.preventDefault();
                                    fileInputRef.current?.click();
                                }
                            }}
                            className={`flex cursor-pointer flex-col items-center justify-center rounded-[4px] border-2 border-dashed px-4 py-5 text-center transition-colors ${
                                dragActive
                                    ? 'border-[#01a9ac] bg-[#01a9ac]/10'
                                    : 'border-[var(--border-default)] bg-[var(--surface-canvas)] hover:border-[#01a9ac]/70'
                            }`}
                        >
                            {uploadForm.data.file ? (
                                <div className="flex w-full items-center justify-between gap-3 text-left">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] bg-[#01a9ac]/15 text-[#01a9ac]">
                                            <FileArchive className="h-5 w-5" />
                                        </span>
                                        <div className="min-w-0">
                                            <div className="truncate font-mono text-[12.5px] font-semibold text-[var(--text-heading)]">
                                                {uploadForm.data.file.name}
                                            </div>
                                            <div className="text-[11.5px] text-[var(--text-muted)]">
                                                {formatBytes(uploadForm.data.file.size)} · Klik untuk mengganti berkas
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={uploadForm.processing}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            selectUploadFile(null);
                                            if (fileInputRef.current) fileInputRef.current.value = '';
                                        }}
                                        aria-label="Hapus berkas terpilih"
                                        className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[2px] text-[var(--text-muted)] hover:bg-[#fe5d70]/15 hover:text-[#fe5d70]"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <Upload className="mb-2 h-7 w-7 text-[#01a9ac]" />
                                    <div className="text-[13px] font-semibold text-[var(--text-heading)]">
                                        Klik untuk memilih berkas atau tarik ke area ini
                                    </div>
                                    <div className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                                        Mendukung arsip hasil unduhan SPMB (.sql.gz) maupun berkas SQL (.sql)
                                    </div>
                                </>
                            )}
                        </div>
                        {(localFileError || uploadForm.errors.file) && (
                            <p className="mt-1.5 mb-0 text-[11.5px] font-medium text-[#fe5d70]">
                                {localFileError ?? uploadForm.errors.file}
                            </p>
                        )}
                    </div>

                    {/* Optional Note */}
                    <div>
                        <label htmlFor="upload_backup_note" className={labelClass}>
                            Catatan Arsip (Opsional)
                        </label>
                        <input
                            id="upload_backup_note"
                            type="text"
                            maxLength={160}
                            value={uploadForm.data.note}
                            onChange={(e) => uploadForm.setData('note', e.target.value)}
                            placeholder="Contoh: Arsip migrasi dari server sekolah lama"
                            className={inputClass}
                        />
                        {uploadForm.errors.note && (
                            <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">{uploadForm.errors.note}</p>
                        )}
                    </div>

                    {/* Restore Confirmation Block */}
                    {uploadMode === 'restore' && (
                        <div className="space-y-3">
                            <div className="rounded-lg border border-[#fe5d70]/40 bg-[#fe5d70]/10 p-3 text-[12px] leading-relaxed text-[var(--text-primary)]">
                                <div className="flex items-start gap-2">
                                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#fe5d70]" />
                                    <span>
                                        <strong className="text-[#fe5d70]">Peringatan:</strong> Seluruh data aktif akan
                                        diganti dengan isi berkas unggahan. Sistem otomatis membuat{' '}
                                        <strong>backup darurat pra-restore</strong> terlebih dahulu dan membatalkan
                                        perubahan secara otomatis bila terjadi galat.
                                    </span>
                                </div>
                            </div>
                            <div>
                                <label htmlFor="upload_restore_confirm" className={labelClass}>
                                    Ketik <span className="font-mono text-[#fe5d70]">RESTORE DATABASE</span> untuk
                                    melanjutkan
                                </label>
                                <input
                                    id="upload_restore_confirm"
                                    type="text"
                                    autoComplete="off"
                                    value={uploadForm.data.confirmation_text}
                                    onChange={(e) => uploadForm.setData('confirmation_text', e.target.value)}
                                    placeholder="RESTORE DATABASE"
                                    className={`${inputClass} font-mono`}
                                />
                                {uploadForm.errors.confirmation_text && (
                                    <p className="mt-1 mb-0 text-[11.5px] font-medium text-[#fe5d70]">
                                        {uploadForm.errors.confirmation_text}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Upload Progress Bar */}
                    {uploadForm.processing && (
                        <div className="space-y-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3">
                            <div className="flex items-center justify-between text-[12px] font-semibold text-[var(--text-heading)]">
                                <span>
                                    {uploadMode === 'restore'
                                        ? 'Mengunggah & memulihkan database...'
                                        : 'Mengunggah & memvalidasi berkas...'}
                                </span>
                                {uploadForm.progress?.percentage !== undefined && (
                                    <span className="font-mono text-[#01a9ac]">{uploadForm.progress.percentage}%</span>
                                )}
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--border-default)]">
                                <div
                                    className="h-full rounded-full bg-[#01a9ac] transition-all duration-200"
                                    style={{ width: `${uploadForm.progress?.percentage ?? 100}%` }}
                                />
                            </div>
                        </div>
                    )}

                    <div className="flex flex-col-reverse gap-2 border-t border-[var(--border-default)] pt-3 sm:flex-row sm:justify-end">
                        <button
                            type="button"
                            disabled={uploadForm.processing}
                            onClick={() => setUploadModalOpen(false)}
                            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-4 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-card-footer)]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={
                                uploadForm.processing ||
                                !uploadForm.data.file ||
                                (uploadMode === 'restore' &&
                                    uploadForm.data.confirmation_text.trim() !== 'RESTORE DATABASE')
                            }
                            className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-[2px] px-5 text-[13px] font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                uploadMode === 'restore'
                                    ? 'bg-[#fe5d70] hover:bg-[#e5485b]'
                                    : 'bg-[#01a9ac] hover:bg-[#018e91]'
                            }`}
                        >
                            {uploadForm.processing ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : uploadMode === 'restore' ? (
                                <RotateCcw className="h-4 w-4" />
                            ) : (
                                <Upload className="h-4 w-4" />
                            )}
                            <span>
                                {uploadForm.processing
                                    ? uploadMode === 'restore'
                                        ? 'Memulihkan...'
                                        : 'Mengunggah...'
                                    : uploadMode === 'restore'
                                      ? 'Unggah & Pulihkan Sekarang'
                                      : 'Unggah ke Daftar Arsip'}
                            </span>
                        </button>
                    </div>
                </form>
            </AppModal>

            {/* Super Admin Restore Confirmation Modal */}
            <AppModal
                open={Boolean(restoreTarget)}
                onClose={() => {
                    if (!restoreForm.processing) setRestoreTarget(null);
                }}
                title="Konfirmasi Pemulihan Database"
                size="md"
            >
                {restoreTarget && (
                    <div className="space-y-4">
                        <div className="rounded-lg border border-[#fe5d70]/40 bg-[#fe5d70]/10 p-3.5 text-[12.5px] leading-relaxed text-[var(--text-primary)]">
                            <div className="flex items-start gap-2.5">
                                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#fe5d70]" />
                                <div className="space-y-1">
                                    <div className="font-bold text-[#fe5d70]">
                                        Perhatian: Data saat ini akan diganti dengan isi arsip backup!
                                    </div>
                                    <p className="m-0 text-[var(--text-muted)]">
                                        Arsip dipilih:{' '}
                                        <span className="font-mono font-semibold text-[var(--text-heading)]">
                                            {restoreTarget.filename}
                                        </span>{' '}
                                        ({formatBytes(restoreTarget.size_bytes)}).
                                    </p>
                                </div>
                            </div>
                        </div>

                        {restoreTarget.can_web_restore ? (
                            <form onSubmit={handleConfirmRestore} className="space-y-4">
                                <div className="rounded-lg border border-[#0ac282]/35 bg-[#0ac282]/10 p-3 text-[12px] leading-relaxed text-[var(--text-primary)]">
                                    <strong className="text-[#0ac282]">Pengaman Otomatis Aktif:</strong> Sebelum
                                    pemulihan dijalankan, sistem otomatis membuat{' '}
                                    <strong>backup darurat pra-restore</strong> dan mengeksekusi pemulihan dalam satu
                                    transaksi atomik (bila terjadi galat, seluruh data batal berubah secara otomatis).
                                </div>

                                <div>
                                    <label htmlFor="restore_confirm_text" className={labelClass}>
                                        Ketik <span className="font-mono text-[#fe5d70]">RESTORE DATABASE</span> untuk
                                        melanjutkan
                                    </label>
                                    <input
                                        id="restore_confirm_text"
                                        type="text"
                                        autoComplete="off"
                                        value={restoreForm.data.confirmation_text}
                                        onChange={(e) => restoreForm.setData('confirmation_text', e.target.value)}
                                        placeholder="RESTORE DATABASE"
                                        className={`${inputClass} font-mono`}
                                    />
                                    {restoreForm.errors.confirmation_text && (
                                        <p className="mt-1 mb-0 text-[11.5px] font-medium text-[#fe5d70]">
                                            {restoreForm.errors.confirmation_text}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                                    <button
                                        type="button"
                                        disabled={restoreForm.processing}
                                        onClick={() => setRestoreTarget(null)}
                                        className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-4 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-card-footer)]"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={
                                            restoreForm.processing ||
                                            restoreForm.data.confirmation_text.trim() !== 'RESTORE DATABASE'
                                        }
                                        className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#fe5d70] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#e5485b] disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        {restoreForm.processing ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <RotateCcw className="h-4 w-4" />
                                        )}
                                        <span>
                                            {restoreForm.processing ? 'Memulihkan Database...' : 'Pulihkan Sekarang'}
                                        </span>
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <div className="space-y-3">
                                <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-muted)]">
                                    Arsip ini dibuat sebagai salinan penuh dari terminal server, sehingga pemulihan
                                    paling aman dijalankan langsung melalui terminal host server:
                                </p>
                                <pre className="m-0 overflow-x-auto rounded-lg border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3 font-mono text-[11.5px] leading-relaxed text-[var(--text-heading)]">
                                    {restoreTarget.terminal_restore_cmd}
                                </pre>
                                <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                                    <button
                                        type="button"
                                        onClick={() => setRestoreTarget(null)}
                                        className="inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-4 text-[12.5px] font-semibold text-[var(--text-primary)]"
                                    >
                                        Tutup
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void handleCopyTerminalCmd(restoreTarget.terminal_restore_cmd)}
                                        className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 text-[12.5px] font-semibold text-white hover:bg-[#018e91]"
                                    >
                                        {copiedCmd ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                        <span>{copiedCmd ? 'Perintah Tersalin' : 'Salin Perintah Terminal'}</span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </AppModal>
        </div>
    );
}
