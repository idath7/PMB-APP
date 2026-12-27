import { Head, router } from '@inertiajs/react';
import { Grid3X3, Save } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { CustomSelect } from '../../../components/ui/CustomSelect';

interface AcademicYearOption {
    id: number;
    name: string;
}

interface WaveOption {
    id: number;
    academic_year_id: number;
    code: string;
    name: string;
    status: string;
}

interface TrackOption {
    id: number;
    code: string;
    name: string;
}

interface MajorOption {
    id: number;
    code: string;
    name: string;
    total_quota: number;
}

interface QuotaRow {
    id: number;
    wave_id: number;
    track_id: number;
    major_id: number;
    quota: number;
}

interface QuotasIndexProps {
    academicYears: AcademicYearOption[];
    waves: WaveOption[];
    selectedWaveId: number | null;
    tracks: TrackOption[];
    majors: MajorOption[];
    quotas: QuotaRow[];
}

export default function QuotasIndex({
    academicYears,
    waves,
    selectedWaveId,
    tracks,
    majors,
    quotas,
}: QuotasIndexProps) {
    const yearMap = useMemo(() => new Map(academicYears.map((y) => [y.id, y.name])), [academicYears]);

    const [matrix, setMatrix] = useState<Record<string, number>>(() => {
        const init: Record<string, number> = {};
        for (const q of quotas) {
            init[`${q.track_id}:${q.major_id}`] = q.quota;
        }
        return init;
    });
    const [saving, setSaving] = useState(false);

    function cellKey(trackId: number, majorId: number) {
        return `${trackId}:${majorId}`;
    }

    function setCell(trackId: number, majorId: number, value: number) {
        setMatrix((prev) => ({
            ...prev,
            [cellKey(trackId, majorId)]: Math.max(0, Number.isNaN(value) ? 0 : value),
        }));
    }

    function changeWave(waveId: number) {
        router.get('/admin/quotas', { wave_id: waveId }, { preserveState: false });
    }

    function handleSave(event: FormEvent) {
        event.preventDefault();
        if (!selectedWaveId) return;

        const entries: { track_id: number; major_id: number; quota: number }[] = [];
        for (const track of tracks) {
            for (const major of majors) {
                entries.push({
                    track_id: track.id,
                    major_id: major.id,
                    quota: matrix[cellKey(track.id, major.id)] ?? 0,
                });
            }
        }

        setSaving(true);
        router.put(
            '/admin/quotas',
            { wave_id: selectedWaveId, entries },
            {
                preserveScroll: true,
                onFinish: () => setSaving(false),
            },
        );
    }

    const majorTotals = useMemo(() => {
        const map = new Map<number, number>();
        for (const major of majors) {
            const sum = tracks.reduce((acc, t) => acc + (matrix[cellKey(t.id, major.id)] ?? 0), 0);
            map.set(major.id, sum);
        }
        return map;
    }, [majors, tracks, matrix]);

    const trackTotals = useMemo(() => {
        const map = new Map<number, number>();
        for (const track of tracks) {
            const sum = majors.reduce((acc, m) => acc + (matrix[cellKey(track.id, m.id)] ?? 0), 0);
            map.set(track.id, sum);
        }
        return map;
    }, [majors, tracks, matrix]);

    const grandTotal = useMemo(() => Array.from(majorTotals.values()).reduce((a, b) => a + b, 0), [majorTotals]);
    const grandCapacity = useMemo(() => majors.reduce((a, m) => a + m.total_quota, 0), [majors]);

    return (
        <>
            <Head title="Matriks Kuota" />
            <PageHeader
                title="Matriks Kuota (Gelombang × Jalur × Jurusan)"
                description="Alokasikan kursi daya tampung tiap jurusan ke masing-masing jalur pendaftaran"
                icon={<Grid3X3 className="h-6 w-6" />}
                iconBgClass="bg-[#404E67]"
                breadcrumbs={[{ label: 'Master SPMB' }, { label: 'Matriks Kuota' }]}
                actions={
                    <CustomSelect
                        value={selectedWaveId ? String(selectedWaveId) : ''}
                        onChange={(val) => changeWave(Number(val))}
                        options={waves.map((w) => ({
                            value: String(w.id),
                            label: `${yearMap.get(w.academic_year_id) ?? ''} — ${w.name} (${w.status})`,
                        }))}
                        className="w-full min-w-[240px] sm:w-auto"
                    />
                }
            />

            <AdmintyCard
                title="Tabel Alokasi Kursi"
                subtitle={`Total alokasi saat ini: ${grandTotal} kursi dari total daya tampung ${grandCapacity} kursi`}
                noPadding
                topBorder="primary"
            >
                <form onSubmit={handleSave} noValidate>
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-[13px]">
                            <thead>
                                <tr className="border-b border-[var(--border-table)] text-[var(--text-heading)]">
                                    <th className="py-3.5 pr-3 pl-5 font-semibold">Jurusan / Peminatan</th>
                                    <th className="px-3 py-3.5 text-center font-semibold">Daya Tampung</th>
                                    {tracks.map((track) => (
                                        <th key={track.id} className="px-3 py-3.5 text-center font-semibold">
                                            <div>{track.name}</div>
                                            <div className="text-[11px] font-normal text-[var(--text-muted)]">
                                                <code>{track.code}</code>
                                            </div>
                                        </th>
                                    ))}
                                    <th className="py-3.5 pr-5 pl-3 text-right font-semibold">Total Alokasi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-default)]">
                                {majors.map((major) => {
                                    const allocated = majorTotals.get(major.id) ?? 0;
                                    const isMatch = allocated === major.total_quota;
                                    const isOver = allocated > major.total_quota;
                                    return (
                                        <tr key={major.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                                            <td className="py-3 pr-3 pl-5">
                                                <div className="font-semibold text-[var(--text-heading)]">
                                                    {major.name}
                                                </div>
                                                <div className="text-[11px] text-[var(--text-muted)]">
                                                    <code>{major.code}</code>
                                                </div>
                                            </td>
                                            <td className="px-3 py-3 text-center font-semibold text-[var(--text-muted)]">
                                                {major.total_quota}
                                            </td>
                                            {tracks.map((track) => (
                                                <td key={track.id} className="px-3 py-3 text-center">
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={10000}
                                                        value={matrix[cellKey(track.id, major.id)] ?? 0}
                                                        onChange={(e) =>
                                                            setCell(track.id, major.id, Number(e.target.value))
                                                        }
                                                        className="w-[76px] rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-2 py-1.5 text-center text-[13px] font-semibold outline-none focus:border-[#01a9ac]"
                                                    />
                                                </td>
                                            ))}
                                            <td className="py-3 pr-5 pl-3 text-right">
                                                <span
                                                    className={`inline-block rounded-[4px] px-2.5 py-0.5 text-[12px] font-bold text-white ${
                                                        isOver
                                                            ? 'bg-[#fe5d70]'
                                                            : isMatch
                                                              ? 'bg-[#0ac282]'
                                                              : 'bg-[#fe9365]'
                                                    }`}
                                                >
                                                    {allocated} / {major.total_quota}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot>
                                <tr className="border-t-2 border-[var(--border-table)] bg-[var(--surface-canvas)] font-bold">
                                    <td className="py-3.5 pr-3 pl-5">Total per Jalur</td>
                                    <td className="px-3 py-3.5 text-center">{grandCapacity}</td>
                                    {tracks.map((track) => (
                                        <td key={track.id} className="px-3 py-3.5 text-center text-[#01a9ac]">
                                            {trackTotals.get(track.id) ?? 0}
                                        </td>
                                    ))}
                                    <td className="py-3.5 pr-5 pl-3 text-right text-[#01a9ac]">{grandTotal} kursi</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--border-default)] px-5 py-4">
                        <p className="m-0 text-[12px] text-[var(--text-muted)]">
                            Hijau = pas daya tampung · Oranye = masih ada sisa kursi · Merah = melebihi daya tampung
                        </p>
                        <button
                            type="submit"
                            disabled={saving || !selectedWaveId}
                            className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-6 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                        >
                            <Save className="h-4 w-4" />
                            <span>{saving ? 'Menyimpan...' : 'Simpan Matriks Kuota'}</span>
                        </button>
                    </div>
                </form>
            </AdmintyCard>
        </>
    );
}
