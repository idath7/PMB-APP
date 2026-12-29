import { Head, router, useForm, usePage } from '@inertiajs/react';
import { KeyRound, Pencil, Plus, Search, Shield, Trash2, Users, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { DataPagination } from '../../../components/ui/DataPagination';
import { NumericInput } from '../../../components/ui/NumericInput';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';
import { useClientPagination } from '../../../hooks/useClientPagination';
import { readUrlQueryParam, useLastViewQuerySync } from '../../../hooks/useLastViewQuery';
import { usePermission } from '../../../hooks/usePermission';
import { useDateFormat } from '../../../lib/datetime';
import type { RoleSummary, SharedProps } from '../../../types/spmb';

interface AdminRow {
    id: number;
    name: string;
    email: string;
    nip: string | null;
    phone: string | null;
    is_super_admin: boolean;
    is_active: boolean;
    must_change_password: boolean;
    last_login_at: string | null;
    created_at: string;
    roles: RoleSummary[];
}

interface RoleOption {
    id: number;
    slug: string;
    name: string;
    is_system: boolean;
}

interface AdminsIndexProps {
    admins: AdminRow[];
    roles: RoleOption[];
    defaultAdminPassword?: string;
}

export default function AdminsIndex({ admins, roles, defaultAdminPassword = '12345678' }: AdminsIndexProps) {
    const page = usePage<SharedProps>();
    const { user: currentUser, isSuperAdmin } = usePermission();
    const confirm = useConfirm();
    const { formatDateTime } = useDateFormat();
    const [search, setSearch] = useState(() => readUrlQueryParam('q') ?? '');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<AdminRow | null>(null);

    useEffect(() => {
        const nextQ = readUrlQueryParam('q') ?? '';
        setSearch((prev) => (prev === nextQ ? prev : nextQ));
    }, [page.url]);

    useLastViewQuerySync({ q: search.trim() || null });

    const form = useForm({
        name: '',
        email: '',
        nip: '',
        phone: '',
        password: '',
        is_super_admin: false,
        is_active: true,
        must_change_password: true,
        role_ids: [] as number[],
    });

    const filteredAdmins = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return admins;
        return admins.filter(
            (admin) =>
                admin.name.toLowerCase().includes(q) ||
                admin.email.toLowerCase().includes(q) ||
                (admin.nip ?? '').toLowerCase().includes(q) ||
                (admin.phone ?? '').toLowerCase().includes(q) ||
                admin.roles.some((r) => r.name.toLowerCase().includes(q)),
        );
    }, [admins, search]);

    const pagination = useClientPagination(filteredAdmins, 25);

    function openCreateModal() {
        setEditing(null);
        form.clearErrors();
        form.setData({
            name: '',
            email: '',
            nip: '',
            phone: '',
            password: '',
            is_super_admin: false,
            is_active: true,
            must_change_password: true,
            role_ids: [],
        });
        setModalOpen(true);
    }

    function openEditModal(admin: AdminRow) {
        setEditing(admin);
        form.clearErrors();
        form.setData({
            name: admin.name,
            email: admin.email,
            nip: admin.nip ?? '',
            phone: admin.phone ?? '',
            password: '',
            is_super_admin: admin.is_super_admin,
            is_active: admin.is_active,
            must_change_password: admin.must_change_password,
            role_ids: admin.roles.map((r) => r.id),
        });
        setModalOpen(true);
    }

    function toggleRoleId(roleId: number) {
        const exists = form.data.role_ids.includes(roleId);
        form.setData(
            'role_ids',
            exists ? form.data.role_ids.filter((id) => id !== roleId) : [...form.data.role_ids, roleId],
        );
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        form.transform((data) => ({
            ...data,
            nip: data.nip.trim() || null,
            phone: data.phone.trim() || null,
            password: data.password.trim() ? data.password : null,
        }));
        if (editing) {
            form.put(`/admin/admins/${editing.id}`, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/admin/admins', {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    }

    async function handleResetDefaultPassword(admin: AdminRow) {
        const ok = await confirm({
            title: 'Reset Password ke Default',
            message: `Reset kata sandi akun "${admin.name}" (${admin.email}) ke password default "${defaultAdminPassword}"? Seluruh sesi login aktif pengguna ini akan dikeluarkan dan wajib mengganti kata sandi saat masuk berikutnya.`,
            confirmLabel: `Reset ke ${defaultAdminPassword}`,
            variant: 'warning',
        });
        if (!ok) return;
        router.post(`/admin/admins/${admin.id}/reset-password-default`, {}, { preserveScroll: true });
    }

    async function handleDelete(admin: AdminRow) {
        const ok = await confirm({
            title: 'Hapus Akun Panitia',
            message: `Hapus akun admin "${admin.name}" (${admin.email})? Akses pengguna ini akan segera dicabut.`,
            confirmLabel: 'Ya, Hapus Akun',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/admins/${admin.id}`, { preserveScroll: true });
    }

    return (
        <>
            <Head title="Akun Panitia" />
            <PageHeader
                title="Manajemen Akun Panitia"
                description="Kelola akun admin dan panitia SPMB beserta NIP, pembagian peran, reset sandi default, dan status aktif"
                icon={<Users className="h-6 w-6" />}
                iconBgClass="bg-[#01a9ac]"
                breadcrumbs={[{ label: 'Pengaturan & Akses' }, { label: 'Akun Panitia' }]}
                actions={
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91]"
                    >
                        <Plus className="h-4 w-4" />
                        <span>Tambah Admin</span>
                    </button>
                }
            />

            <AdmintyCard
                title={`Daftar Akun Admin (${filteredAdmins.length})`}
                subtitle={`Akun baru otomatis memakai kata sandi default ${defaultAdminPassword} bila dikosongkan dan wajib diganti saat login pertama`}
                noPadding
            >
                <div className="border-y border-[var(--border-default)] bg-[var(--surface-canvas)]/70 px-4 py-3 sm:px-5">
                    <div className="relative max-w-sm">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                pagination.resetPage();
                            }}
                            placeholder="Cari nama, NIP, email, WhatsApp, atau role..."
                            className="min-h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-1.5 pr-8 pl-8 text-[12.5px] text-[var(--text-primary)] outline-none focus:border-[#01a9ac]"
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
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[860px] border-collapse text-left text-[13px]">
                        <thead>
                            <tr className="border-b border-[var(--border-table)] text-[var(--text-heading)]">
                                <th className="py-3 pr-3 pl-5 font-semibold">Admin</th>
                                <th className="px-3 py-3 font-semibold">NIP</th>
                                <th className="px-3 py-3 font-semibold">WhatsApp</th>
                                <th className="px-3 py-3 font-semibold">Role Diberikan</th>
                                <th className="px-3 py-3 font-semibold">Status</th>
                                <th className="px-3 py-3 font-semibold">Login Terakhir</th>
                                <th className="py-3 pr-5 pl-3 text-right font-semibold">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-default)]">
                            {pagination.pageItems.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="px-5 py-8 text-center text-[13px] text-[var(--text-muted)]"
                                    >
                                        Tidak ada akun panitia yang cocok.
                                    </td>
                                </tr>
                            ) : (
                                pagination.pageItems.map((admin) => {
                                    const lockedSuper = admin.is_super_admin && !isSuperAdmin;
                                    const isSelf = admin.id === currentUser?.id;
                                    return (
                                        <tr
                                            key={admin.id}
                                            className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                                        >
                                            <td className="py-3.5 pr-3 pl-5">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-semibold text-[var(--text-heading)]">
                                                        {admin.name}
                                                    </span>
                                                    {admin.is_super_admin && (
                                                        <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#fe5d70] px-2 py-0.5 text-[10px] font-semibold text-white">
                                                            <Shield className="h-2.5 w-2.5" />
                                                            SUPER ADMIN
                                                        </span>
                                                    )}
                                                    {admin.must_change_password && (
                                                        <span className="rounded-[4px] bg-[#fe9365]/20 px-2 py-0.5 text-[10px] font-bold text-[#c95d2c] dark:text-[#feb798]">
                                                            Wajib Ganti Sandi
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[12px] text-[var(--text-muted)]">
                                                    {admin.email}
                                                </div>
                                            </td>
                                            <td className="px-3 py-3.5 font-mono text-[12px] whitespace-nowrap text-[var(--text-primary)]">
                                                {admin.nip || <span className="text-[var(--text-muted)]">—</span>}
                                            </td>
                                            <td className="px-3 py-3.5 whitespace-nowrap text-[var(--text-muted)]">
                                                {admin.phone || '—'}
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <div className="flex flex-wrap gap-1.5">
                                                    {admin.roles.length === 0 ? (
                                                        <span className="text-[12px] text-[var(--text-muted)]">
                                                            {admin.is_super_admin ? 'Bypass Penuh' : 'Belum ada role'}
                                                        </span>
                                                    ) : (
                                                        admin.roles.map((role) => (
                                                            <span
                                                                key={role.id}
                                                                className="rounded-[4px] bg-[#01a9ac]/15 px-2 py-0.5 text-[11px] font-semibold text-[#01a9ac]"
                                                            >
                                                                {role.name}
                                                            </span>
                                                        ))
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <span
                                                    className={`inline-block rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold text-white ${
                                                        admin.is_active ? 'bg-[#0ac282]' : 'bg-[#919aa3]'
                                                    }`}
                                                >
                                                    {admin.is_active ? 'Aktif' : 'Nonaktif'}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3.5 text-[12px] whitespace-nowrap text-[var(--text-muted)]">
                                                {admin.last_login_at
                                                    ? formatDateTime(admin.last_login_at)
                                                    : 'Belum pernah'}
                                            </td>
                                            <td className="py-3.5 pr-5 pl-3 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={isSelf || lockedSuper}
                                                        onClick={() => handleResetDefaultPassword(admin)}
                                                        title={`Reset kata sandi ke default (${defaultAdminPassword})`}
                                                        aria-label={`Reset sandi ${admin.name}`}
                                                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe9365] px-2.5 py-1 text-[12px] font-semibold text-[#c95d2c] transition-colors hover:bg-[#fe9365] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#feb798]"
                                                    >
                                                        <KeyRound className="h-3 w-3" />
                                                        <span>Reset Sandi</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={lockedSuper}
                                                        onClick={() => openEditModal(admin)}
                                                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-[#01a9ac] px-2.5 py-1 text-[12px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                                                    >
                                                        <Pencil className="h-3 w-3" />
                                                        <span>Edit</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isSelf || lockedSuper}
                                                        onClick={() => handleDelete(admin)}
                                                        aria-label={`Hapus ${admin.name}`}
                                                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe5d70] px-2.5 py-1 text-[12px] font-semibold text-[#fe5d70] transition-colors hover:bg-[#fe5d70] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                                                    >
                                                        <Trash2 className="h-3 w-3" />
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
                    meta={pagination.meta}
                    itemLabel="akun"
                    onPageChange={pagination.setPage}
                    onPerPageChange={pagination.setPerPage}
                />
            </AdmintyCard>

            {/* Modal Create/Edit Admin */}
            <AppModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? `Edit Akun: ${editing.name}` : 'Tambah Akun Panitia Baru'}
                size="md"
            >
                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Nama Lengkap</label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.name && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.name}</p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">NIP / NIY (Opsional)</label>
                            <NumericInput
                                maxLength={30}
                                value={form.data.nip}
                                onChange={(digits) => form.setData('nip', digits)}
                                placeholder="5–30 digit angka (bisa untuk login)"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 font-mono text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.nip && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.nip}</p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Email Login</label>
                            <input
                                type="email"
                                required
                                value={form.data.email}
                                onChange={(e) => form.setData('email', e.target.value)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.email && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.email}</p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Nomor WhatsApp</label>
                            <NumericInput
                                maxLength={15}
                                value={form.data.phone}
                                onChange={(digits) => form.setData('phone', digits)}
                                placeholder="0812xxxxxxxx (angka saja)"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.phone && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.phone}</p>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">
                            Password{' '}
                            <span className="font-normal text-[var(--text-muted)]">
                                {editing
                                    ? '(kosongkan jika tidak diganti)'
                                    : `(kosongkan untuk default: ${defaultAdminPassword})`}
                            </span>
                        </label>
                        <input
                            type="password"
                            value={form.data.password}
                            onChange={(e) => form.setData('password', e.target.value)}
                            placeholder={
                                editing
                                    ? 'Kosongkan jika tetap'
                                    : `Default otomatis: ${defaultAdminPassword} (opsional)`
                            }
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                        {form.errors.password && (
                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.password}</p>
                        )}
                    </div>

                    <div>
                        <label className="mb-2 block text-[13px] font-semibold">Pilih Multi-Role Panitia</label>
                        <div className="grid grid-cols-1 gap-2 rounded-[4px] border border-[var(--border-default)] p-3 sm:grid-cols-2">
                            {roles.map((role) => (
                                <ToggleRow
                                    key={role.id}
                                    size="sm"
                                    checked={form.data.role_ids.includes(role.id)}
                                    onChange={() => toggleRoleId(role.id)}
                                    label={<span className="text-[13px]">{role.name}</span>}
                                    className="rounded px-2 py-1.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                                />
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 border-t border-[var(--border-default)] pt-4 sm:flex-row sm:flex-wrap sm:gap-6">
                        <ToggleRow
                            checked={form.data.is_active}
                            onChange={(val) => form.setData('is_active', val)}
                            variant="success"
                            label={<span className="text-[13px] font-semibold">Akun Aktif</span>}
                            className="sm:w-auto"
                        />

                        {editing?.id !== currentUser?.id && (
                            <ToggleRow
                                checked={form.data.must_change_password}
                                onChange={(val) => form.setData('must_change_password', val)}
                                variant="primary"
                                label={
                                    <span className="text-[13px] font-semibold">
                                        Wajib Ganti Sandi Saat Login Berikutnya
                                    </span>
                                }
                                className="sm:w-auto"
                            />
                        )}

                        {isSuperAdmin && (
                            <ToggleRow
                                checked={form.data.is_super_admin}
                                onChange={(val) => form.setData('is_super_admin', val)}
                                variant="danger"
                                label={
                                    <span className="text-[13px] font-semibold text-[#fe5d70]">
                                        Jadikan Super Admin (Akses Penuh)
                                    </span>
                                }
                                className="sm:w-auto"
                            />
                        )}
                    </div>
                    {(form.errors.is_super_admin || form.errors.is_active) && (
                        <p className="m-0 text-[12px] text-[#fe5d70]">
                            {form.errors.is_super_admin || form.errors.is_active}
                        </p>
                    )}

                    <div className="flex justify-end gap-2.5 border-t border-[var(--border-default)] pt-4">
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
                            className="cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:opacity-60"
                        >
                            {form.processing ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Buat Admin'}
                        </button>
                    </div>
                </form>
            </AppModal>
        </>
    );
}
