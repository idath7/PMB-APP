import { Head, router, useForm } from '@inertiajs/react';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';

interface MajorRow {
    id: number;
    code: string;
    name: string;
    description: string | null;
    total_quota: number;
    is_active: boolean;
    sort_order: number;
}

export default function MajorsIndex({ majors }: { majors: MajorRow[] }) {
    const confirm = useConfirm();
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<MajorRow | null>(null);

    const form = useForm({
        code: '',
        name: '',
        description: '',
        total_quota: 36,
        is_active: true,
        sort_order: majors.length + 1,
    });

    const totalActiveMajors = majors.filter((m) => m.is_active).length;
    const totalQuota = majors.filter((m) => m.is_active).reduce((sum, m) => sum + m.total_quota, 0);

    function openCreate() {
        setEditing(null);
        form.clearErrors();
        form.setData({
            code: '',
            name: '',
            description: '',
            total_quota: 36,
            is_active: true,
            sort_order: majors.length + 1,
        });
        setModalOpen(true);
    }

    function openEdit(major: MajorRow) {
        setEditing(major);
        form.clearErrors();
        form.setData({
            code: major.code,
            name: major.name,
            description: major.description ?? '',
            total_quota: major.total_quota,
            is_active: major.is_active,
            sort_order: major.sort_order,
        });
        setModalOpen(true);
    }

    function submit(event: FormEvent) {
        event.preventDefault();
        if (editing) {
            form.put(`/admin/majors/${editing.id}`, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/admin/majors', {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    }

    async function handleDelete(major: MajorRow) {
        const ok = await confirm({
            title: 'Hapus Jurusan',
            message: `Hapus jurusan "${major.name}" (${major.code})?`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/majors/${major.id}`, { preserveScroll: true });
    }

    return (
        <>
            <Head title="Jurusan / Peminatan" />
            <PageHeader
                title="Master Jurusan / Peminatan SMA/SMK"
                description={`Total ${totalActiveMajors} jurusan aktif dengan total daya tampung ${totalQuota} kursi`}
                icon={<BookOpen className="h-6 w-6" />}
                iconBgClass="bg-[#0ac282]"
                breadcrumbs={[{ label: 'Master SPMB' }, { label: 'Jurusan / Peminatan' }]}
                actions={
                    <button
                        type="button"
                        onClick={openCreate}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91]"
                    >
                        <Plus className="h-4 w-4" />
                        <span>Tambah Jurusan</span>
                    </button>
                }
            />

            <AdmintyCard
                title={`Daftar Jurusan (${majors.length})`}
                subtitle="Daya tampung jurusan menjadi acuan pemetaan matriks kuota per jalur dan gelombang"
                noPadding
                topBorder="success"
            >
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13px]">
                        <thead>
                            <tr className="border-b border-[var(--border-table)] text-[var(--text-heading)]">
                                <th className="py-3 pr-3 pl-5 font-semibold">Kode</th>
                                <th className="px-3 py-3 font-semibold">Nama Jurusan / Peminatan</th>
                                <th className="px-3 py-3 text-center font-semibold">Daya Tampung</th>
                                <th className="px-3 py-3 text-center font-semibold">Urutan</th>
                                <th className="px-3 py-3 font-semibold">Status</th>
                                <th className="py-3 pr-5 pl-3 text-right font-semibold">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-default)]">
                            {majors.map((major) => (
                                <tr
                                    key={major.id}
                                    className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                                >
                                    <td className="py-3.5 pr-3 pl-5">
                                        <span className="inline-block rounded-[4px] bg-[#404E67] px-2.5 py-0.5 text-[12px] font-bold text-white">
                                            {major.code}
                                        </span>
                                    </td>
                                    <td className="px-3 py-3.5">
                                        <div className="font-semibold text-[var(--text-heading)]">{major.name}</div>
                                        {major.description && (
                                            <div className="text-[12px] text-[var(--text-muted)]">
                                                {major.description}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-3 py-3.5 text-center">
                                        <span className="inline-block rounded-[10px] bg-[#01a9ac]/15 px-3 py-0.5 text-[12px] font-bold text-[#01a9ac]">
                                            {major.total_quota} kursi
                                        </span>
                                    </td>
                                    <td className="px-3 py-3.5 text-center text-[var(--text-muted)]">
                                        {major.sort_order}
                                    </td>
                                    <td className="px-3 py-3.5">
                                        <span
                                            className={`inline-block rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold text-white ${
                                                major.is_active ? 'bg-[#0ac282]' : 'bg-[#919aa3]'
                                            }`}
                                        >
                                            {major.is_active ? 'Aktif' : 'Nonaktif'}
                                        </span>
                                    </td>
                                    <td className="py-3.5 pr-5 pl-3 text-right">
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => openEdit(major)}
                                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-[#01a9ac] px-2.5 py-1 text-[12px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                            >
                                                <Pencil className="h-3 w-3" />
                                                <span>Edit</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(major)}
                                                className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1.5 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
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
            </AdmintyCard>

            <AppModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? `Edit Jurusan: ${editing.name}` : 'Tambah Jurusan Baru'}
                size="md"
            >
                <form onSubmit={submit} noValidate className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Kode</label>
                            <input
                                type="text"
                                required
                                value={form.data.code}
                                onChange={(e) => form.setData('code', e.target.value)}
                                placeholder="RPL"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.code && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.code}</p>
                            )}
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-[13px] font-semibold">Nama Jurusan</label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                placeholder="Rekayasa Perangkat Lunak"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.name && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.name}</p>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Deskripsi</label>
                        <textarea
                            rows={3}
                            value={form.data.description}
                            onChange={(e) => form.setData('description', e.target.value)}
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Total Daya Tampung</label>
                            <input
                                type="number"
                                min={0}
                                required
                                value={form.data.total_quota}
                                onChange={(e) => form.setData('total_quota', Number(e.target.value))}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.total_quota && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.total_quota}</p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Urutan Tampil</label>
                            <input
                                type="number"
                                min={0}
                                value={form.data.sort_order}
                                onChange={(e) => form.setData('sort_order', Number(e.target.value))}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.sort_order && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.sort_order}</p>
                            )}
                        </div>
                    </div>

                    <ToggleRow
                        checked={form.data.is_active}
                        onChange={(val) => form.setData('is_active', val)}
                        variant="success"
                        label={<span className="text-[13px] font-semibold">Jurusan Aktif Menerima Pendaftar</span>}
                    />

                    <div className="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            Simpan Jurusan
                        </button>
                    </div>
                </form>
            </AppModal>
        </>
    );
}
