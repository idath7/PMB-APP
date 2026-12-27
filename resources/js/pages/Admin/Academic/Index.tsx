import { Head, router, useForm } from '@inertiajs/react';
import { CalendarRange, CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DateInput } from '../../../components/ui/DateInput';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';
import { useDateFormat } from '../../../lib/datetime';

interface AcademicYearRow {
    id: number;
    name: string;
    is_active: boolean;
    description: string | null;
}

interface AdmissionWaveRow {
    id: number;
    academic_year_id: number;
    code: string;
    name: string;
    registration_start_date: string;
    registration_end_date: string;
    announcement_date: string | null;
    reregistration_start_date: string | null;
    reregistration_end_date: string | null;
    is_paid_registration: boolean;
    registration_fee: string;
    is_paid_reregistration: boolean;
    reregistration_fee: string;
    status: string;
}

interface AcademicIndexProps {
    academicYears: AcademicYearRow[];
    waves: AdmissionWaveRow[];
    paymentModuleEnabled: boolean;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
    open: { label: 'Dibuka', cls: 'bg-[#0ac282]' },
    draft: { label: 'Draft', cls: 'bg-[#919aa3]' },
    closed: { label: 'Ditutup', cls: 'bg-[#fe9365]' },
    announced: { label: 'Diumumkan', cls: 'bg-[#01a9ac]' },
};

export default function AcademicIndex({ academicYears, waves, paymentModuleEnabled }: AcademicIndexProps) {
    const confirm = useConfirm();
    const { formatDate } = useDateFormat();
    const [yearModalOpen, setYearModalOpen] = useState(false);
    const [editingYear, setEditingYear] = useState<AcademicYearRow | null>(null);
    const [waveModalOpen, setWaveModalOpen] = useState(false);
    const [editingWave, setEditingWave] = useState<AdmissionWaveRow | null>(null);

    const activeYear = academicYears.find((y) => y.is_active) ?? academicYears[0];

    const yearForm = useForm({
        name: '',
        is_active: false,
        description: '',
    });

    const waveForm = useForm({
        academic_year_id: activeYear?.id ?? 0,
        code: '',
        name: '',
        registration_start_date: '2027-06-01',
        registration_end_date: '2027-06-30',
        announcement_date: '',
        reregistration_start_date: '',
        reregistration_end_date: '',
        is_paid_registration: false,
        registration_fee: '0.00',
        is_paid_reregistration: false,
        reregistration_fee: '0.00',
        status: 'draft',
    });

    function openCreateYear() {
        setEditingYear(null);
        yearForm.clearErrors();
        yearForm.setData({ name: '', is_active: academicYears.length === 0, description: '' });
        setYearModalOpen(true);
    }

    function openEditYear(year: AcademicYearRow) {
        setEditingYear(year);
        yearForm.clearErrors();
        yearForm.setData({
            name: year.name,
            is_active: year.is_active,
            description: year.description ?? '',
        });
        setYearModalOpen(true);
    }

    function submitYear(event: FormEvent) {
        event.preventDefault();
        if (editingYear) {
            yearForm.put(`/admin/academic-years/${editingYear.id}`, {
                preserveScroll: true,
                onSuccess: () => setYearModalOpen(false),
            });
        } else {
            yearForm.post('/admin/academic-years', {
                preserveScroll: true,
                onSuccess: () => setYearModalOpen(false),
            });
        }
    }

    async function deleteYear(year: AcademicYearRow) {
        if (year.is_active) return;
        const ok = await confirm({
            title: 'Hapus Tahun Ajaran',
            message: `Hapus Tahun Ajaran "${year.name}" beserta seluruh gelombangnya? Tindakan ini tidak dapat dibatalkan.`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/academic-years/${year.id}`, { preserveScroll: true });
    }

    function openCreateWave() {
        setEditingWave(null);
        waveForm.clearErrors();
        waveForm.setData({
            academic_year_id: activeYear?.id ?? 0,
            code: '',
            name: '',
            registration_start_date: '2027-06-01',
            registration_end_date: '2027-06-30',
            announcement_date: '',
            reregistration_start_date: '',
            reregistration_end_date: '',
            is_paid_registration: false,
            registration_fee: '0.00',
            is_paid_reregistration: false,
            reregistration_fee: '0.00',
            status: 'draft',
        });
        setWaveModalOpen(true);
    }

    function openEditWave(wave: AdmissionWaveRow) {
        setEditingWave(wave);
        waveForm.clearErrors();
        waveForm.setData({
            academic_year_id: wave.academic_year_id,
            code: wave.code,
            name: wave.name,
            registration_start_date: wave.registration_start_date,
            registration_end_date: wave.registration_end_date,
            announcement_date: wave.announcement_date ?? '',
            reregistration_start_date: wave.reregistration_start_date ?? '',
            reregistration_end_date: wave.reregistration_end_date ?? '',
            is_paid_registration: wave.is_paid_registration,
            registration_fee: wave.registration_fee,
            is_paid_reregistration: wave.is_paid_reregistration,
            reregistration_fee: wave.reregistration_fee,
            status: wave.status,
        });
        setWaveModalOpen(true);
    }

    function submitWave(event: FormEvent) {
        event.preventDefault();
        if (editingWave) {
            waveForm.put(`/admin/waves/${editingWave.id}`, {
                preserveScroll: true,
                onSuccess: () => setWaveModalOpen(false),
            });
        } else {
            waveForm.post('/admin/waves', {
                preserveScroll: true,
                onSuccess: () => setWaveModalOpen(false),
            });
        }
    }

    async function deleteWave(wave: AdmissionWaveRow) {
        const ok = await confirm({
            title: 'Hapus Gelombang Pendaftaran',
            message: `Hapus gelombang "${wave.name}" (${wave.code})?`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/waves/${wave.id}`, { preserveScroll: true });
    }

    const yearNameById = new Map(academicYears.map((y) => [y.id, y.name]));

    return (
        <>
            <Head title="Tahun Ajaran & Gelombang" />
            <PageHeader
                title="Tahun Ajaran & Gelombang SPMB"
                description="Atur periode aktif, jadwal pendaftaran, dan status biaya opsional (default Gratis Rp 0)"
                icon={<CalendarRange className="h-6 w-6" />}
                iconBgClass="bg-[#01a9ac]"
                breadcrumbs={[{ label: 'Master SPMB' }, { label: 'Tahun Ajaran & Gelombang' }]}
                actions={
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={openCreateYear}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border border-[#01a9ac] px-3.5 py-2 text-[13px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white"
                        >
                            <Plus className="h-4 w-4" />
                            <span>Tahun Ajaran</span>
                        </button>
                        <button
                            type="button"
                            disabled={academicYears.length === 0}
                            onClick={openCreateWave}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:opacity-50"
                        >
                            <Plus className="h-4 w-4" />
                            <span>Tambah Gelombang</span>
                        </button>
                    </div>
                }
            />

            <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
                {/* Tahun Ajaran List */}
                <div className="xl:col-span-4">
                    <AdmintyCard
                        title={`Tahun Ajaran (${academicYears.length})`}
                        subtitle="Hanya satu tahun ajaran yang aktif pada satu waktu"
                        noPadding
                    >
                        <div className="divide-y divide-[var(--border-default)]">
                            {academicYears.map((year) => (
                                <div key={year.id} className="flex items-start justify-between gap-3 px-5 py-4">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[14px] font-semibold text-[var(--text-heading)]">
                                                {year.name}
                                            </span>
                                            {year.is_active && (
                                                <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#0ac282] px-2 py-0.5 text-[10px] font-semibold text-white">
                                                    <CheckCircle2 className="h-2.5 w-2.5" />
                                                    AKTIF
                                                </span>
                                            )}
                                        </div>
                                        {year.description && (
                                            <p className="mt-1 mb-0 text-[12px] text-[var(--text-muted)]">
                                                {year.description}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => openEditYear(year)}
                                            className="cursor-pointer rounded p-1.5 text-[#01a9ac] hover:bg-[#01a9ac]/10"
                                            title="Edit Tahun Ajaran"
                                        >
                                            <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            disabled={year.is_active}
                                            onClick={() => deleteYear(year)}
                                            className="cursor-pointer rounded p-1.5 text-[#fe5d70] hover:bg-[#fe5d70]/10 disabled:cursor-not-allowed disabled:opacity-35"
                                            title="Hapus Tahun Ajaran"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </AdmintyCard>
                </div>

                {/* Gelombang Table */}
                <div className="xl:col-span-8">
                    <AdmintyCard
                        title={`Gelombang Pendaftaran (${waves.length})`}
                        subtitle={
                            paymentModuleEnabled
                                ? 'Modul pembayaran aktif — Anda dapat mengatur biaya per gelombang'
                                : 'Default Gratis (Rp 0) — pendaftar otomatis melompati langkah pembayaran'
                        }
                        noPadding
                        topBorder="primary"
                    >
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-[13px]">
                                <thead>
                                    <tr className="border-b border-[var(--border-table)] text-[var(--text-heading)]">
                                        <th className="py-3 pr-3 pl-5 font-semibold">Gelombang</th>
                                        <th className="px-3 py-3 font-semibold">Jadwal Daftar</th>
                                        <th className="px-3 py-3 font-semibold">Pengumuman</th>
                                        <th className="px-3 py-3 font-semibold">Biaya</th>
                                        <th className="px-3 py-3 font-semibold">Status</th>
                                        <th className="py-3 pr-5 pl-3 text-right font-semibold">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--border-default)]">
                                    {waves.map((wave) => {
                                        const badge = STATUS_BADGE[wave.status] ?? STATUS_BADGE.draft;
                                        return (
                                            <tr
                                                key={wave.id}
                                                className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                                            >
                                                <td className="py-3.5 pr-3 pl-5">
                                                    <div className="font-semibold text-[var(--text-heading)]">
                                                        {wave.name}
                                                    </div>
                                                    <div className="text-[12px] text-[var(--text-muted)]">
                                                        <code>{wave.code}</code> ·{' '}
                                                        {yearNameById.get(wave.academic_year_id) ?? '—'}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5 whitespace-nowrap text-[12px]">
                                                    <div>{formatDate(wave.registration_start_date)}</div>
                                                    <div className="text-[var(--text-muted)]">
                                                        s/d {formatDate(wave.registration_end_date)}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5 whitespace-nowrap text-[12px] text-[var(--text-muted)]">
                                                    {formatDate(wave.announcement_date)}
                                                </td>
                                                <td className="px-3 py-3.5">
                                                    {wave.is_paid_registration ? (
                                                        <span className="inline-block rounded-[4px] bg-[#fe9365]/15 px-2 py-0.5 text-[11px] font-semibold text-[#fe9365]">
                                                            Rp {Number(wave.registration_fee).toLocaleString('id-ID')}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-block rounded-[4px] bg-[#0ac282]/15 px-2 py-0.5 text-[11px] font-semibold text-[#0ac282]">
                                                            Gratis (Rp 0)
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3.5">
                                                    <span
                                                        className={`inline-block rounded-[4px] px-2 py-0.5 text-[11px] font-semibold text-white ${badge.cls}`}
                                                    >
                                                        {badge.label}
                                                    </span>
                                                </td>
                                                <td className="py-3.5 pr-5 pl-3 text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditWave(wave)}
                                                            className="cursor-pointer rounded-[2px] border border-[#01a9ac] px-2.5 py-1 text-[12px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => deleteWave(wave)}
                                                            className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1.5 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </AdmintyCard>
                </div>
            </div>

            {/* Modal Tahun Ajaran */}
            <AppModal
                open={yearModalOpen}
                onClose={() => setYearModalOpen(false)}
                title={editingYear ? `Edit Tahun Ajaran ${editingYear.name}` : 'Tambah Tahun Ajaran'}
                size="sm"
            >
                <form onSubmit={submitYear} noValidate className="space-y-4">
                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Nama Tahun Ajaran</label>
                        <input
                            type="text"
                            required
                            value={yearForm.data.name}
                            onChange={(e) => yearForm.setData('name', e.target.value)}
                            placeholder="2027/2028"
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                        {yearForm.errors.name && (
                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{yearForm.errors.name}</p>
                        )}
                    </div>
                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Keterangan</label>
                        <textarea
                            rows={2}
                            value={yearForm.data.description}
                            onChange={(e) => yearForm.setData('description', e.target.value)}
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                        {yearForm.errors.description && (
                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{yearForm.errors.description}</p>
                        )}
                    </div>
                    <ToggleRow
                        checked={yearForm.data.is_active}
                        onChange={(val) => yearForm.setData('is_active', val)}
                        variant="success"
                        label={<span className="text-[13px] font-semibold">Jadikan Tahun Ajaran Aktif</span>}
                    />
                    <div className="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            onClick={() => setYearModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={yearForm.processing}
                            className="cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            Simpan
                        </button>
                    </div>
                </form>
            </AppModal>

            {/* Modal Gelombang */}
            <AppModal
                open={waveModalOpen}
                onClose={() => setWaveModalOpen(false)}
                title={editingWave ? `Edit Gelombang: ${editingWave.name}` : 'Tambah Gelombang Baru'}
                size="lg"
            >
                <form onSubmit={submitWave} noValidate className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Tahun Ajaran</label>
                            <CustomSelect
                                value={String(waveForm.data.academic_year_id)}
                                onChange={(val) => waveForm.setData('academic_year_id', Number(val))}
                                options={academicYears.map((y) => ({ value: String(y.id), label: y.name }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Kode Gelombang</label>
                            <input
                                type="text"
                                required
                                value={waveForm.data.code}
                                onChange={(e) => waveForm.setData('code', e.target.value)}
                                placeholder="GEL-1"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {waveForm.errors.code && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{waveForm.errors.code}</p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Status</label>
                            <CustomSelect
                                value={waveForm.data.status}
                                onChange={(val) => waveForm.setData('status', val)}
                                options={[
                                    { value: 'draft', label: 'Draft' },
                                    { value: 'open', label: 'Dibuka' },
                                    { value: 'closed', label: 'Ditutup' },
                                    { value: 'announced', label: 'Diumumkan' },
                                ]}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Nama Gelombang</label>
                        <input
                            type="text"
                            required
                            value={waveForm.data.name}
                            onChange={(e) => waveForm.setData('name', e.target.value)}
                            placeholder="Gelombang 1 (Utama)"
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                        {waveForm.errors.name && (
                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{waveForm.errors.name}</p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Tgl Buka Daftar</label>
                            <DateInput
                                required
                                value={waveForm.data.registration_start_date}
                                onChange={(iso) => waveForm.setData('registration_start_date', iso)}
                            />
                            {waveForm.errors.registration_start_date && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                    {waveForm.errors.registration_start_date}
                                </p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Tgl Tutup Daftar</label>
                            <DateInput
                                required
                                value={waveForm.data.registration_end_date}
                                onChange={(iso) => waveForm.setData('registration_end_date', iso)}
                            />
                            {waveForm.errors.registration_end_date && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                    {waveForm.errors.registration_end_date}
                                </p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Tgl Pengumuman</label>
                            <DateInput
                                value={waveForm.data.announcement_date}
                                onChange={(iso) => waveForm.setData('announcement_date', iso)}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Mulai Daftar Ulang</label>
                            <DateInput
                                value={waveForm.data.reregistration_start_date}
                                onChange={(iso) => waveForm.setData('reregistration_start_date', iso)}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Selesai Daftar Ulang</label>
                            <DateInput
                                value={waveForm.data.reregistration_end_date}
                                onChange={(iso) => waveForm.setData('reregistration_end_date', iso)}
                            />
                        </div>
                    </div>

                    {/* Optional Fee Box — Default Free Rp 0 */}
                    <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-4">
                        <div className="mb-2 text-[13px] font-semibold text-[var(--text-heading)]">
                            Biaya Pendaftaran & Daftar Ulang (Opsional — Default Gratis Rp 0)
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <ToggleRow
                                    checked={waveForm.data.is_paid_registration}
                                    onChange={(val) => waveForm.setData('is_paid_registration', val)}
                                    label={<span className="text-[13px]">Kenakan Biaya Formulir</span>}
                                />
                                {waveForm.data.is_paid_registration && (
                                    <>
                                        <input
                                            type="number"
                                            min={0}
                                            step="1000"
                                            value={waveForm.data.registration_fee}
                                            onChange={(e) => waveForm.setData('registration_fee', e.target.value)}
                                            placeholder="150000"
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px] outline-none focus:border-[#01a9ac]"
                                        />
                                        {waveForm.errors.registration_fee && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {waveForm.errors.registration_fee}
                                            </p>
                                        )}
                                    </>
                                )}
                            </div>

                            <div className="space-y-2">
                                <ToggleRow
                                    checked={waveForm.data.is_paid_reregistration}
                                    onChange={(val) => waveForm.setData('is_paid_reregistration', val)}
                                    label={<span className="text-[13px]">Kenakan Biaya Daftar Ulang</span>}
                                />
                                {waveForm.data.is_paid_reregistration && (
                                    <>
                                        <input
                                            type="number"
                                            min={0}
                                            step="1000"
                                            value={waveForm.data.reregistration_fee}
                                            onChange={(e) => waveForm.setData('reregistration_fee', e.target.value)}
                                            placeholder="500000"
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px] outline-none focus:border-[#01a9ac]"
                                        />
                                        {waveForm.errors.reregistration_fee && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {waveForm.errors.reregistration_fee}
                                            </p>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            onClick={() => setWaveModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={waveForm.processing}
                            className="cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            Simpan Gelombang
                        </button>
                    </div>
                </form>
            </AppModal>
        </>
    );
}
