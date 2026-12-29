import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Award, Check, FileCheck2, Pencil, Plus, Sliders, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';
import { readUrlEnumParam, readUrlIntParam, useLastViewQuerySync } from '../../../hooks/useLastViewQuery';
import type { SharedProps } from '../../../types/spmb';

interface AcademicYearOption {
    id: number;
    name: string;
    is_active: boolean;
}

interface DocumentRequirement {
    id: number;
    track_id: number;
    code: string;
    label: string;
    description: string | null;
    is_required: boolean;
    allowed_mimes: string;
    max_size_kb: number;
    sort_order: number;
}

interface ScoringComponent {
    id: number;
    track_id: number;
    code: string;
    label: string;
    input_source: string;
    weight_percent: string;
    min_value: string;
    max_value: string;
    tie_breaker_priority: number;
    is_active: boolean;
}

interface WaveOption {
    id: number;
    code: string;
    name: string;
    status: string;
}

interface TrackItem {
    id: number;
    academic_year_id: number;
    code: string;
    name: string;
    description: string | null;
    max_major_choices: number;
    allow_second_choice_spillover: boolean;
    is_free_override: boolean;
    is_active: boolean;
    sort_order: number;
    wave_ids: number[];
    documents: DocumentRequirement[];
    scoring_components: ScoringComponent[];
}

interface TracksIndexProps {
    academicYears: AcademicYearOption[];
    selectedYearId: number | null;
    waves?: WaveOption[];
    tracks: TrackItem[];
}

export default function TracksIndex({ academicYears, selectedYearId, waves = [], tracks }: TracksIndexProps) {
    const page = usePage<SharedProps>();
    const { school } = page.props;
    const confirm = useConfirm();
    const [selectedTrackId, setSelectedTrackId] = useState<number>(() => {
        const fromUrl = readUrlIntParam('track', 0, 1);
        if (fromUrl > 0 && tracks.some((t) => t.id === fromUrl)) {
            return fromUrl;
        }
        return tracks[0]?.id ?? 0;
    });
    const [activeTab, setActiveTab] = useState<'documents' | 'scoring'>(() =>
        readUrlEnumParam('tab', ['documents', 'scoring'] as const, 'documents'),
    );
    const [restrictToWaves, setRestrictToWaves] = useState(false);

    const paymentEnabled = school.payment_module_enabled;
    const admissionCfg = school.admission_config;
    const selectionEnabled = admissionCfg?.selection_module_enabled ?? false;
    const majorSelectionEnabled = admissionCfg?.major_selection_enabled ?? true;
    const effectiveTab: 'documents' | 'scoring' = selectionEnabled ? activeTab : 'documents';

    useEffect(() => {
        const fromUrl = readUrlIntParam('track', 0, 1);
        if (fromUrl > 0 && tracks.some((t) => t.id === fromUrl)) {
            setSelectedTrackId(fromUrl);
        } else if (!tracks.some((t) => t.id === selectedTrackId)) {
            setSelectedTrackId(tracks[0]?.id ?? 0);
        }
        const nextTab = readUrlEnumParam('tab', ['documents', 'scoring'] as const, 'documents');
        setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page.url, tracks]);

    useLastViewQuerySync({
        track: selectedTrackId && selectedTrackId !== tracks[0]?.id ? selectedTrackId : null,
        tab: effectiveTab === 'documents' ? null : effectiveTab,
    });

    const [trackModalOpen, setTrackModalOpen] = useState(false);
    const [editingTrack, setEditingTrack] = useState<TrackItem | null>(null);
    const [docModalOpen, setDocModalOpen] = useState(false);
    const [editingDoc, setEditingDoc] = useState<DocumentRequirement | null>(null);
    const [scoreModalOpen, setScoreModalOpen] = useState(false);
    const [editingScore, setEditingScore] = useState<ScoringComponent | null>(null);

    const selectedTrack = useMemo(
        () => tracks.find((t) => t.id === selectedTrackId) ?? tracks[0] ?? null,
        [tracks, selectedTrackId],
    );

    const totalWeight = useMemo(() => {
        if (!selectedTrack) return 0;
        return selectedTrack.scoring_components
            .filter((c) => c.is_active)
            .reduce((sum, c) => sum + Number(c.weight_percent), 0);
    }, [selectedTrack]);

    const trackForm = useForm({
        academic_year_id: selectedYearId ?? academicYears[0]?.id ?? 0,
        code: '',
        name: '',
        description: '',
        max_major_choices: 2,
        allow_second_choice_spillover: true,
        is_free_override: false,
        is_active: true,
        sort_order: tracks.length + 1,
        wave_ids: [] as number[],
    });

    const docForm = useForm({
        code: '',
        label: '',
        description: '',
        is_required: true,
        allowed_mimes: 'pdf,jpg,jpeg,png',
        max_size_kb: 2048,
        sort_order: 1,
    });

    const scoreForm = useForm({
        code: '',
        label: '',
        input_source: 'committee_input',
        weight_percent: '50.00',
        min_value: '0.00',
        max_value: '100.00',
        tie_breaker_priority: 1,
        is_active: true,
    });

    function changeYear(yearId: number) {
        router.get('/admin/tracks', { academic_year_id: yearId }, { preserveState: false });
    }

    function openCreateTrack() {
        setEditingTrack(null);
        setRestrictToWaves(false);
        trackForm.clearErrors();
        trackForm.setData({
            academic_year_id: selectedYearId ?? academicYears[0]?.id ?? 0,
            code: '',
            name: '',
            description: '',
            max_major_choices: majorSelectionEnabled ? 2 : 1,
            allow_second_choice_spillover: majorSelectionEnabled && selectionEnabled,
            is_free_override: false,
            is_active: true,
            sort_order: tracks.length + 1,
            wave_ids: [],
        });
        setTrackModalOpen(true);
    }

    function openEditTrack(track: TrackItem) {
        setEditingTrack(track);
        setRestrictToWaves((track.wave_ids?.length ?? 0) > 0);
        trackForm.clearErrors();
        trackForm.setData({
            academic_year_id: track.academic_year_id,
            code: track.code,
            name: track.name,
            description: track.description ?? '',
            max_major_choices: track.max_major_choices,
            allow_second_choice_spillover: track.allow_second_choice_spillover,
            is_free_override: track.is_free_override,
            is_active: track.is_active,
            sort_order: track.sort_order,
            wave_ids: track.wave_ids ?? [],
        });
        setTrackModalOpen(true);
    }

    function toggleWaveLink(waveId: number) {
        const current = trackForm.data.wave_ids;
        if (current.includes(waveId)) {
            trackForm.setData(
                'wave_ids',
                current.filter((id) => id !== waveId),
            );
        } else {
            trackForm.setData('wave_ids', [...current, waveId]);
        }
    }

    function submitTrack(event: FormEvent) {
        event.preventDefault();
        trackForm.transform((data) => {
            const maxChoices = majorSelectionEnabled ? data.max_major_choices : (editingTrack?.max_major_choices ?? 1);
            const showSpillover = majorSelectionEnabled && selectionEnabled && maxChoices >= 2;
            return {
                ...data,
                max_major_choices: maxChoices,
                allow_second_choice_spillover: showSpillover
                    ? data.allow_second_choice_spillover
                    : (editingTrack?.allow_second_choice_spillover ?? false),
                is_free_override: paymentEnabled ? data.is_free_override : (editingTrack?.is_free_override ?? false),
                wave_ids: restrictToWaves ? data.wave_ids : [],
            };
        });
        if (editingTrack) {
            trackForm.put(`/admin/tracks/${editingTrack.id}`, {
                preserveScroll: true,
                onSuccess: () => setTrackModalOpen(false),
            });
        } else {
            trackForm.post('/admin/tracks', {
                preserveScroll: true,
                onSuccess: () => setTrackModalOpen(false),
            });
        }
    }

    async function deleteTrack(track: TrackItem) {
        const ok = await confirm({
            title: 'Hapus Jalur Pendaftaran',
            message: `Hapus jalur "${track.name}" beserta syarat berkas dan komponen nilainya?`,
            confirmLabel: 'Ya, Hapus Jalur',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/tracks/${track.id}`, { preserveScroll: true });
    }

    function openCreateDoc() {
        if (!selectedTrack) return;
        setEditingDoc(null);
        docForm.clearErrors();
        docForm.setData({
            code: '',
            label: '',
            description: '',
            is_required: true,
            allowed_mimes: 'pdf,jpg,jpeg,png',
            max_size_kb: 2048,
            sort_order: selectedTrack.documents.length + 1,
        });
        setDocModalOpen(true);
    }

    function openEditDoc(doc: DocumentRequirement) {
        setEditingDoc(doc);
        docForm.clearErrors();
        docForm.setData({
            code: doc.code,
            label: doc.label,
            description: doc.description ?? '',
            is_required: doc.is_required,
            allowed_mimes: doc.allowed_mimes,
            max_size_kb: doc.max_size_kb,
            sort_order: doc.sort_order,
        });
        setDocModalOpen(true);
    }

    function submitDoc(event: FormEvent) {
        event.preventDefault();
        if (!selectedTrack) return;
        if (editingDoc) {
            docForm.put(`/admin/track-documents/${editingDoc.id}`, {
                preserveScroll: true,
                onSuccess: () => setDocModalOpen(false),
            });
        } else {
            docForm.post(`/admin/tracks/${selectedTrack.id}/documents`, {
                preserveScroll: true,
                onSuccess: () => setDocModalOpen(false),
            });
        }
    }

    async function deleteDoc(doc: DocumentRequirement) {
        const ok = await confirm({
            title: 'Hapus Syarat Berkas',
            message: `Hapus syarat berkas "${doc.label}"?`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/track-documents/${doc.id}`, { preserveScroll: true });
    }

    function openCreateScore() {
        if (!selectedTrack) return;
        setEditingScore(null);
        scoreForm.clearErrors();
        scoreForm.setData({
            code: '',
            label: '',
            input_source: 'committee_input',
            weight_percent: String(Math.max(0, 100 - totalWeight)),
            min_value: '0.00',
            max_value: '100.00',
            tie_breaker_priority: selectedTrack.scoring_components.length + 1,
            is_active: true,
        });
        setScoreModalOpen(true);
    }

    function openEditScore(comp: ScoringComponent) {
        setEditingScore(comp);
        scoreForm.clearErrors();
        scoreForm.setData({
            code: comp.code,
            label: comp.label,
            input_source: comp.input_source,
            weight_percent: comp.weight_percent,
            min_value: comp.min_value,
            max_value: comp.max_value,
            tie_breaker_priority: comp.tie_breaker_priority,
            is_active: comp.is_active,
        });
        setScoreModalOpen(true);
    }

    function submitScore(event: FormEvent) {
        event.preventDefault();
        if (!selectedTrack) return;
        if (editingScore) {
            scoreForm.put(`/admin/track-scoring/${editingScore.id}`, {
                preserveScroll: true,
                onSuccess: () => setScoreModalOpen(false),
            });
        } else {
            scoreForm.post(`/admin/tracks/${selectedTrack.id}/scoring`, {
                preserveScroll: true,
                onSuccess: () => setScoreModalOpen(false),
            });
        }
    }

    async function deleteScore(comp: ScoringComponent) {
        const ok = await confirm({
            title: 'Hapus Komponen Penilaian',
            message: `Hapus komponen penilaian "${comp.label}"?`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/track-scoring/${comp.id}`, { preserveScroll: true });
    }

    const waveNameById = useMemo(() => new Map(waves.map((w) => [w.id, w.name])), [waves]);
    const pageLabel = selectionEnabled ? 'Jalur, Syarat & Bobot' : 'Jalur & Syarat Berkas';
    const showSpilloverToggle = majorSelectionEnabled && selectionEnabled && trackForm.data.max_major_choices >= 2;

    return (
        <>
            <Head title={pageLabel} />
            <PageHeader
                title={
                    selectionEnabled
                        ? 'Jalur Pendaftaran, Syarat Berkas & Bobot Nilai'
                        : 'Jalur Pendaftaran & Syarat Berkas'
                }
                description={
                    selectionEnabled
                        ? 'Atur jalur SPMB beserta syarat berkas dan rumus bobot penilaian seleksi per jalur'
                        : 'Atur jalur pendaftaran dan kelengkapan syarat berkas per jalur'
                }
                icon={<Sliders className="h-6 w-6" />}
                iconBgClass="bg-[#fe9365]"
                breadcrumbs={[{ label: 'Master SPMB' }, { label: pageLabel }]}
                actions={
                    <div className="flex flex-wrap items-center gap-2.5">
                        {academicYears.length > 0 && (
                            <CustomSelect
                                value={selectedYearId ? String(selectedYearId) : ''}
                                onChange={(val) => changeYear(Number(val))}
                                options={academicYears.map((y) => ({
                                    value: String(y.id),
                                    label: `TA ${y.name}${y.is_active ? ' (Aktif)' : ''}`,
                                }))}
                                className="min-w-[175px]"
                            />
                        )}
                        <button
                            type="button"
                            disabled={academicYears.length === 0}
                            onClick={openCreateTrack}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Plus className="h-4 w-4" />
                            <span>Tambah Jalur</span>
                        </button>
                    </div>
                }
            />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                {/* Left Track Selector */}
                <div className="xl:col-span-4">
                    <AdmintyCard title={`Daftar Jalur (${tracks.length})`} noPadding>
                        <div className="divide-y divide-[var(--border-default)]">
                            {tracks.length === 0 ? (
                                <div className="px-5 py-6 text-center text-[13px] text-[var(--text-muted)]">
                                    {academicYears.length === 0
                                        ? 'Buat Tahun Ajaran terlebih dahulu di menu Tapel & Gelombang.'
                                        : 'Belum ada jalur pendaftaran. Klik tombol + Tambah Jalur untuk memulai.'}
                                </div>
                            ) : (
                                tracks.map((track) => {
                                    const active = selectedTrack?.id === track.id;
                                    const summaryParts: string[] = [];
                                    if (majorSelectionEnabled) {
                                        summaryParts.push(`Maks ${track.max_major_choices} pilihan`);
                                    }
                                    summaryParts.push(`${track.documents.length} berkas`);
                                    if (selectionEnabled) {
                                        summaryParts.push(`${track.scoring_components.length} komponen nilai`);
                                    }
                                    return (
                                        <div
                                            key={track.id}
                                            className={`relative flex items-start justify-between gap-2 px-5 py-4 transition-colors ${
                                                active
                                                    ? 'bg-[#01a9ac]/10'
                                                    : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                                            }`}
                                        >
                                            {active && (
                                                <span className="absolute top-0 left-0 h-full w-[3px] bg-[#01a9ac]" />
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setSelectedTrackId(track.id)}
                                                className="min-w-0 flex-1 cursor-pointer text-left"
                                            >
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="text-[14px] font-semibold text-[var(--text-heading)]">
                                                        {track.name}
                                                    </span>
                                                    <span className="rounded-[4px] bg-[#404E67] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                                        {track.code}
                                                    </span>
                                                    {paymentEnabled && track.is_free_override && (
                                                        <span className="rounded-[4px] bg-[#0ac282] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                                            Bebas Biaya
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="mt-1 mb-0 text-[12px] text-[var(--text-muted)]">
                                                    {summaryParts.join(' · ')}
                                                </p>
                                                {waves.length > 0 && (
                                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                                        {track.wave_ids && track.wave_ids.length > 0 ? (
                                                            track.wave_ids.map((wid) => (
                                                                <span
                                                                    key={wid}
                                                                    className="rounded-[3px] border border-[#01a9ac]/35 bg-[#01a9ac]/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#01a9ac]"
                                                                >
                                                                    {waveNameById.get(wid) ?? `Gelombang #${wid}`}
                                                                </span>
                                                            ))
                                                        ) : (
                                                            <span className="rounded-[3px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-muted)]">
                                                                Semua Gelombang
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </button>

                                            <div className="flex shrink-0 items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => openEditTrack(track)}
                                                    className="cursor-pointer rounded p-1 text-[#01a9ac] hover:bg-[#01a9ac]/10"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => deleteTrack(track)}
                                                    className="cursor-pointer rounded p-1 text-[#fe5d70] hover:bg-[#fe5d70]/10"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </AdmintyCard>
                </div>

                {/* Right Track Configuration Tabs */}
                <div className="xl:col-span-8">
                    {selectedTrack && (
                        <AdmintyCard
                            title={`Konfigurasi ${selectedTrack.name}`}
                            subtitle={selectedTrack.description || `Kode jalur: ${selectedTrack.code}`}
                            topBorder="warning"
                        >
                            {/* Adminty Material Tabs */}
                            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)]">
                                <div className="flex overflow-x-auto">
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('documents')}
                                        className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 px-4 py-3 text-[13px] font-semibold sm:px-5 ${
                                            effectiveTab === 'documents' ? 'text-[#01a9ac]' : 'text-[var(--text-muted)]'
                                        }`}
                                    >
                                        <FileCheck2 className="h-4 w-4" />
                                        <span>Syarat Berkas ({selectedTrack.documents.length})</span>
                                        {effectiveTab === 'documents' && (
                                            <span className="absolute right-0 bottom-0 left-0 h-[4px] bg-[#01a9ac]" />
                                        )}
                                    </button>
                                    {selectionEnabled && (
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('scoring')}
                                            className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 px-4 py-3 text-[13px] font-semibold sm:px-5 ${
                                                effectiveTab === 'scoring'
                                                    ? 'text-[#01a9ac]'
                                                    : 'text-[var(--text-muted)]'
                                            }`}
                                        >
                                            <Award className="h-4 w-4" />
                                            <span>Komponen Nilai & Bobot ({totalWeight.toFixed(0)}%)</span>
                                            {effectiveTab === 'scoring' && (
                                                <span className="absolute right-0 bottom-0 left-0 h-[4px] bg-[#01a9ac]" />
                                            )}
                                        </button>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={effectiveTab === 'documents' ? openCreateDoc : openCreateScore}
                                    className="mb-2 inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>
                                        {effectiveTab === 'documents' ? 'Tambah Berkas' : 'Tambah Komponen Nilai'}
                                    </span>
                                </button>
                            </div>

                            {effectiveTab === 'documents' ? (
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-[13px]">
                                        <thead>
                                            <tr className="border-b border-[var(--border-table)]">
                                                <th className="py-2.5 pr-3 font-semibold">Berkas</th>
                                                <th className="px-3 py-2.5 font-semibold">Sifat</th>
                                                <th className="px-3 py-2.5 font-semibold">Format & Maks</th>
                                                <th className="py-2.5 pl-3 text-right font-semibold">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[var(--border-default)]">
                                            {selectedTrack.documents.length === 0 ? (
                                                <tr>
                                                    <td
                                                        colSpan={4}
                                                        className="py-6 text-center text-[13px] text-[var(--text-muted)]"
                                                    >
                                                        Belum ada syarat berkas untuk jalur ini. Klik{' '}
                                                        <strong>+ Tambah Berkas</strong> bila diperlukan.
                                                    </td>
                                                </tr>
                                            ) : (
                                                selectedTrack.documents.map((doc) => (
                                                    <tr key={doc.id}>
                                                        <td className="py-3 pr-3">
                                                            <div className="font-semibold text-[var(--text-heading)]">
                                                                {doc.label}{' '}
                                                                <code className="text-[11px] text-[var(--text-muted)]">
                                                                    ({doc.code})
                                                                </code>
                                                            </div>
                                                            {doc.description && (
                                                                <div className="text-[12px] text-[var(--text-muted)]">
                                                                    {doc.description}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-3">
                                                            <span
                                                                className={`inline-block rounded-[4px] px-2 py-0.5 text-[11px] font-semibold text-white ${
                                                                    doc.is_required ? 'bg-[#fe5d70]' : 'bg-[#919aa3]'
                                                                }`}
                                                            >
                                                                {doc.is_required ? 'Wajib' : 'Opsional'}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-3 text-[12px] text-[var(--text-muted)]">
                                                            <code>{doc.allowed_mimes}</code> · maks{' '}
                                                            {(doc.max_size_kb / 1024).toFixed(1)} MB
                                                        </td>
                                                        <td className="py-3 pl-3 text-right">
                                                            <div className="inline-flex items-center gap-1.5">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEditDoc(doc)}
                                                                    className="cursor-pointer rounded-[2px] border border-[#01a9ac] px-2 py-1 text-[11px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                                                >
                                                                    Edit
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => deleteDoc(doc)}
                                                                    className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <div
                                        className={`flex items-center justify-between rounded-[4px] border-l-4 px-4 py-2.5 text-[13px] ${
                                            Math.abs(totalWeight - 100) < 0.01
                                                ? 'border-[#0ac282] bg-[#0ac282]/10 text-[#0ac282]'
                                                : 'border-[#fe9365] bg-[#fe9365]/10 text-[#fe9365]'
                                        }`}
                                    >
                                        <span>
                                            Total Bobot Aktif Jalur <strong>{selectedTrack.name}</strong>:
                                        </span>
                                        <span className="text-[15px] font-bold">{totalWeight.toFixed(2)}% / 100%</span>
                                    </div>

                                    <div className="overflow-x-auto">
                                        <table className="w-full border-collapse text-left text-[13px]">
                                            <thead>
                                                <tr className="border-b border-[var(--border-table)]">
                                                    <th className="py-2.5 pr-3 font-semibold">Komponen Nilai</th>
                                                    <th className="px-3 py-2.5 font-semibold">Sumber Input</th>
                                                    <th className="px-3 py-2.5 text-center font-semibold">Bobot</th>
                                                    <th className="px-3 py-2.5 text-center font-semibold">Skala</th>
                                                    <th className="px-3 py-2.5 text-center font-semibold">Tie-Break</th>
                                                    <th className="py-2.5 pl-3 text-right font-semibold">Aksi</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--border-default)]">
                                                {selectedTrack.scoring_components.map((comp) => (
                                                    <tr key={comp.id}>
                                                        <td className="py-3 pr-3">
                                                            <div className="font-semibold text-[var(--text-heading)]">
                                                                {comp.label}
                                                            </div>
                                                            <div className="text-[11px] text-[var(--text-muted)]">
                                                                <code>{comp.code}</code>
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-3 text-[12px] text-[var(--text-muted)]">
                                                            {comp.input_source === 'committee_input'
                                                                ? 'Input Panitia'
                                                                : comp.input_source === 'applicant_self'
                                                                  ? 'Isian Pendaftar'
                                                                  : 'Hitung Sistem'}
                                                        </td>
                                                        <td className="px-3 py-3 text-center">
                                                            <span className="rounded-[10px] bg-[#01a9ac]/15 px-2.5 py-0.5 text-[12px] font-bold text-[#01a9ac]">
                                                                {comp.weight_percent}%
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-3 text-center text-[12px] text-[var(--text-muted)]">
                                                            {comp.min_value} – {comp.max_value}
                                                        </td>
                                                        <td className="px-3 py-3 text-center font-semibold">
                                                            #{comp.tie_breaker_priority}
                                                        </td>
                                                        <td className="py-3 pl-3 text-right">
                                                            <div className="inline-flex items-center gap-1.5">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEditScore(comp)}
                                                                    className="cursor-pointer rounded-[2px] border border-[#01a9ac] px-2 py-1 text-[11px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                                                >
                                                                    Edit
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => deleteScore(comp)}
                                                                    className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </AdmintyCard>
                    )}
                </div>
            </div>

            {/* Modal Jalur */}
            <AppModal
                open={trackModalOpen}
                onClose={() => setTrackModalOpen(false)}
                title={editingTrack ? `Edit Jalur: ${editingTrack.name}` : 'Tambah Jalur Pendaftaran'}
                size="md"
            >
                <form onSubmit={submitTrack} noValidate className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Kode Jalur</label>
                            <input
                                type="text"
                                required
                                value={trackForm.data.code}
                                onChange={(e) => trackForm.setData('code', e.target.value)}
                                placeholder="BEASISWA"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {trackForm.errors.code && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{trackForm.errors.code}</p>
                            )}
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-[13px] font-semibold">Nama Jalur</label>
                            <input
                                type="text"
                                required
                                value={trackForm.data.name}
                                onChange={(e) => trackForm.setData('name', e.target.value)}
                                placeholder="Jalur Beasiswa Unggulan"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {trackForm.errors.name && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{trackForm.errors.name}</p>
                            )}
                        </div>
                    </div>
                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Deskripsi</label>
                        <textarea
                            rows={2}
                            value={trackForm.data.description}
                            onChange={(e) => trackForm.setData('description', e.target.value)}
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                    </div>
                    <div className={`grid grid-cols-1 gap-4 ${majorSelectionEnabled ? 'sm:grid-cols-2' : ''}`}>
                        {majorSelectionEnabled && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">Maks Pilihan Jurusan</label>
                                <CustomSelect
                                    value={String(trackForm.data.max_major_choices)}
                                    onChange={(val) => trackForm.setData('max_major_choices', Number(val))}
                                    options={[
                                        { value: '1', label: '1 Jurusan' },
                                        { value: '2', label: '2 Jurusan (Pilihan 1 & 2)' },
                                        { value: '3', label: '3 Jurusan' },
                                    ]}
                                />
                            </div>
                        )}
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Urutan Tampil</label>
                            <input
                                type="number"
                                min={0}
                                value={trackForm.data.sort_order}
                                onChange={(e) => trackForm.setData('sort_order', Number(e.target.value))}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                    </div>
                    {waves.length > 0 && (
                        <div className="space-y-2.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                            <ToggleRow
                                size="sm"
                                checked={restrictToWaves}
                                onChange={(enabled) => {
                                    setRestrictToWaves(enabled);
                                    if (!enabled) {
                                        trackForm.setData('wave_ids', []);
                                    }
                                }}
                                label={<span className="text-[13px] font-semibold">Batasi ke Gelombang Tertentu</span>}
                                description={
                                    restrictToWaves
                                        ? 'Pilih gelombang yang membuka jalur pendaftaran ini.'
                                        : 'Nonaktif berarti jalur ini terbuka pada seluruh gelombang dalam tahun ajaran.'
                                }
                            />
                            {restrictToWaves && (
                                <div className="flex flex-wrap gap-2 border-t border-[var(--border-default)] pt-2.5">
                                    {waves.map((wave) => {
                                        const selected = trackForm.data.wave_ids.includes(wave.id);
                                        return (
                                            <button
                                                key={wave.id}
                                                type="button"
                                                onClick={() => toggleWaveLink(wave.id)}
                                                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                                                    selected
                                                        ? 'border-[#01a9ac] bg-[#01a9ac] text-white'
                                                        : 'border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[#01a9ac]/60'
                                                }`}
                                            >
                                                {selected && <Check className="h-3.5 w-3.5" />}
                                                <span>{wave.name}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="space-y-2.5">
                        {showSpilloverToggle && (
                            <ToggleRow
                                checked={trackForm.data.allow_second_choice_spillover}
                                onChange={(val) => trackForm.setData('allow_second_choice_spillover', val)}
                                label={
                                    <span className="text-[13px]">
                                        Izinkan limpahan ke Pilihan Jurusan 2 jika Pilihan 1 penuh
                                    </span>
                                }
                            />
                        )}
                        {paymentEnabled && (
                            <ToggleRow
                                checked={trackForm.data.is_free_override}
                                onChange={(val) => trackForm.setData('is_free_override', val)}
                                variant="success"
                                label={<span className="text-[13px]">Bebaskan biaya pendaftaran khusus jalur ini</span>}
                            />
                        )}
                        <ToggleRow
                            checked={trackForm.data.is_active}
                            onChange={(val) => trackForm.setData('is_active', val)}
                            label={<span className="text-[13px]">Jalur Aktif</span>}
                        />
                    </div>
                    <div className="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            onClick={() => setTrackModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={trackForm.processing}
                            className="cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            Simpan Jalur
                        </button>
                    </div>
                </form>
            </AppModal>

            {/* Modal Syarat Dokumen */}
            <AppModal
                open={docModalOpen}
                onClose={() => setDocModalOpen(false)}
                title={editingDoc ? 'Edit Syarat Berkas' : 'Tambah Syarat Berkas'}
                size="sm"
            >
                <form onSubmit={submitDoc} noValidate className="space-y-4">
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Kode</label>
                            <input
                                type="text"
                                required
                                value={docForm.data.code}
                                onChange={(e) => docForm.setData('code', e.target.value)}
                                placeholder="SKL"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                            {docForm.errors.code && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{docForm.errors.code}</p>
                            )}
                        </div>
                        <div className="col-span-2">
                            <label className="mb-1 block text-[13px] font-semibold">Nama Berkas</label>
                            <input
                                type="text"
                                required
                                value={docForm.data.label}
                                onChange={(e) => docForm.setData('label', e.target.value)}
                                placeholder="Scan Surat Keterangan Lulus"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                            {docForm.errors.label && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{docForm.errors.label}</p>
                            )}
                        </div>
                    </div>
                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Petunjuk / Keterangan</label>
                        <textarea
                            rows={2}
                            value={docForm.data.description}
                            onChange={(e) => docForm.setData('description', e.target.value)}
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Format Diizinkan</label>
                            <input
                                type="text"
                                required
                                value={docForm.data.allowed_mimes}
                                onChange={(e) => docForm.setData('allowed_mimes', e.target.value)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Maks Ukuran (KB)</label>
                            <input
                                type="number"
                                min={100}
                                max={20480}
                                required
                                value={docForm.data.max_size_kb}
                                onChange={(e) => docForm.setData('max_size_kb', Number(e.target.value))}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                            {docForm.errors.max_size_kb && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{docForm.errors.max_size_kb}</p>
                            )}
                        </div>
                    </div>
                    <ToggleRow
                        checked={docForm.data.is_required}
                        onChange={(val) => docForm.setData('is_required', val)}
                        variant="danger"
                        label={<span className="text-[13px] font-semibold">Wajib diunggah pendaftar</span>}
                    />
                    <div className="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            onClick={() => setDocModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={docForm.processing}
                            className="cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            Simpan Berkas
                        </button>
                    </div>
                </form>
            </AppModal>

            {/* Modal Komponen Nilai */}
            <AppModal
                open={scoreModalOpen}
                onClose={() => setScoreModalOpen(false)}
                title={editingScore ? 'Edit Komponen Nilai' : 'Tambah Komponen Nilai'}
                size="md"
            >
                <form onSubmit={submitScore} noValidate className="space-y-4">
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Kode</label>
                            <input
                                type="text"
                                required
                                value={scoreForm.data.code}
                                onChange={(e) => scoreForm.setData('code', e.target.value)}
                                placeholder="TES_TULIS"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                            {scoreForm.errors.code && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{scoreForm.errors.code}</p>
                            )}
                        </div>
                        <div className="col-span-2">
                            <label className="mb-1 block text-[13px] font-semibold">Nama Komponen</label>
                            <input
                                type="text"
                                required
                                value={scoreForm.data.label}
                                onChange={(e) => scoreForm.setData('label', e.target.value)}
                                placeholder="Nilai Tes Akademik"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                            {scoreForm.errors.label && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{scoreForm.errors.label}</p>
                            )}
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Sumber Nilai</label>
                            <CustomSelect
                                value={scoreForm.data.input_source}
                                onChange={(val) => scoreForm.setData('input_source', val)}
                                options={[
                                    { value: 'committee_input', label: 'Input Panitia / Penilai' },
                                    { value: 'applicant_self', label: 'Isian Calon Murid (Rapor)' },
                                    { value: 'system_computed', label: 'Hitung Otomatis Sistem' },
                                ]}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Bobot (%)</label>
                            <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.5"
                                required
                                value={scoreForm.data.weight_percent}
                                onChange={(e) => scoreForm.setData('weight_percent', e.target.value)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Nilai Min</label>
                            <input
                                type="number"
                                step="0.01"
                                required
                                value={scoreForm.data.min_value}
                                onChange={(e) => scoreForm.setData('min_value', e.target.value)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Nilai Maks</label>
                            <input
                                type="number"
                                step="0.01"
                                required
                                value={scoreForm.data.max_value}
                                onChange={(e) => scoreForm.setData('max_value', e.target.value)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                            {scoreForm.errors.max_value && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{scoreForm.errors.max_value}</p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Tie-Break #</label>
                            <input
                                type="number"
                                min={1}
                                max={20}
                                required
                                value={scoreForm.data.tie_breaker_priority}
                                onChange={(e) => scoreForm.setData('tie_breaker_priority', Number(e.target.value))}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            onClick={() => setScoreModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={scoreForm.processing}
                            className="cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            Simpan Komponen
                        </button>
                    </div>
                </form>
            </AppModal>
        </>
    );
}
