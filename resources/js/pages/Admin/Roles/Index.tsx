import { Head, router, useForm, usePage } from '@inertiajs/react';
import { KeyRound, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';
import { readUrlIntParam, useLastViewQuerySync } from '../../../hooks/useLastViewQuery';
import type { SharedProps } from '../../../types/spmb';

interface RoleRow {
    id: number;
    slug: string;
    name: string;
    description: string | null;
    is_system: boolean;
    permission_ids: number[];
    user_count: number;
}

interface PermissionRow {
    id: number;
    key: string;
    group_name: string;
    label: string;
    description: string | null;
}

interface RolesIndexProps {
    roles: RoleRow[];
    permissions: PermissionRow[];
}

export default function RolesIndex({ roles, permissions }: RolesIndexProps) {
    const page = usePage<SharedProps>();
    const confirm = useConfirm();
    const [selectedRoleId, setSelectedRoleId] = useState<number>(() => {
        const fromUrl = readUrlIntParam('role', 0, 1);
        if (fromUrl > 0 && roles.some((r) => r.id === fromUrl)) {
            return fromUrl;
        }
        return roles[0]?.id ?? 0;
    });
    const [createModalOpen, setCreateModalOpen] = useState(false);

    const selectedRole = useMemo(
        () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
        [roles, selectedRoleId],
    );

    useLastViewQuerySync({
        role: selectedRole && selectedRole.id !== roles[0]?.id ? selectedRole.id : null,
    });

    const groupedPermissions = useMemo(() => {
        const map = new Map<string, PermissionRow[]>();
        for (const perm of permissions) {
            const list = map.get(perm.group_name) ?? [];
            list.push(perm);
            map.set(perm.group_name, list);
        }
        return Array.from(map.entries());
    }, [permissions]);

    const editForm = useForm({
        name: selectedRole?.name ?? '',
        description: selectedRole?.description ?? '',
        permission_ids: selectedRole?.permission_ids ?? ([] as number[]),
    });

    const createForm = useForm({
        slug: '',
        name: '',
        description: '',
        permission_ids: [] as number[],
    });

    useEffect(() => {
        const fromUrl = readUrlIntParam('role', 0, 1);
        const target = fromUrl > 0 ? roles.find((r) => r.id === fromUrl) : (roles[0] ?? null);
        if (target && target.id !== selectedRoleId) {
            setSelectedRoleId(target.id);
            editForm.clearErrors();
            editForm.setData({
                name: target.name,
                description: target.description ?? '',
                permission_ids: target.permission_ids,
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page.url]);

    function selectRole(role: RoleRow) {
        setSelectedRoleId(role.id);
        editForm.clearErrors();
        editForm.setData({
            name: role.name,
            description: role.description ?? '',
            permission_ids: role.permission_ids,
        });
    }

    function toggleEditPermission(permissionId: number) {
        const has = editForm.data.permission_ids.includes(permissionId);
        editForm.setData(
            'permission_ids',
            has
                ? editForm.data.permission_ids.filter((id) => id !== permissionId)
                : [...editForm.data.permission_ids, permissionId],
        );
    }

    function toggleGroupPermissions(items: PermissionRow[]) {
        const ids = items.map((i) => i.id);
        const allSelected = ids.every((id) => editForm.data.permission_ids.includes(id));
        if (allSelected) {
            editForm.setData(
                'permission_ids',
                editForm.data.permission_ids.filter((id) => !ids.includes(id)),
            );
        } else {
            const merged = Array.from(new Set([...editForm.data.permission_ids, ...ids]));
            editForm.setData('permission_ids', merged);
        }
    }

    function handleUpdate(event: FormEvent) {
        event.preventDefault();
        if (!selectedRole) return;
        editForm.put(`/admin/roles/${selectedRole.id}`, {
            preserveScroll: true,
        });
    }

    function handleCreate(event: FormEvent) {
        event.preventDefault();
        createForm.post('/admin/roles', {
            preserveScroll: true,
            onSuccess: () => {
                setCreateModalOpen(false);
                createForm.reset();
            },
        });
    }

    async function handleDelete(role: RoleRow) {
        if (role.is_system) return;
        const ok = await confirm({
            title: 'Hapus Role Kustom',
            message: `Hapus role kustom "${role.name}"?`,
            confirmLabel: 'Ya, Hapus Role',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/roles/${role.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                const fallback = roles.find((r) => r.id !== role.id);
                if (fallback) selectRole(fallback);
            },
        });
    }

    return (
        <>
            <Head title="Role & Hak Akses" />
            <PageHeader
                title="Role & Hak Akses Panitia"
                description="Atur pembagian kewenangan dan izin akses menu untuk setiap peran panitia SPMB"
                icon={<KeyRound className="h-6 w-6" />}
                iconBgClass="bg-[#404E67]"
                breadcrumbs={[{ label: 'Pengaturan & Akses' }, { label: 'Role & Hak Akses' }]}
                actions={
                    <button
                        type="button"
                        onClick={() => setCreateModalOpen(true)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91]"
                    >
                        <Plus className="h-4 w-4" />
                        <span>Buat Role Kustom</span>
                    </button>
                }
            />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                {/* Left Role List */}
                <div className="xl:col-span-4">
                    <AdmintyCard
                        title={`Daftar Role (${roles.length})`}
                        subtitle="Pilih role untuk mengatur matriks izinnya"
                        noPadding
                    >
                        <div className="divide-y divide-[var(--border-default)]">
                            {roles.map((role) => {
                                const active = selectedRole?.id === role.id;
                                return (
                                    <button
                                        key={role.id}
                                        type="button"
                                        onClick={() => selectRole(role)}
                                        className={`relative flex w-full cursor-pointer items-start justify-between gap-3 px-5 py-4 text-left transition-colors ${
                                            active
                                                ? 'bg-[#01a9ac]/10'
                                                : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                                        }`}
                                    >
                                        {active && (
                                            <span className="absolute top-0 left-0 h-full w-[3px] bg-[#01a9ac]" />
                                        )}
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[14px] font-semibold text-[var(--text-heading)]">
                                                    {role.name}
                                                </span>
                                                <span
                                                    className={`rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold text-white ${
                                                        role.is_system ? 'bg-[#404E67]' : 'bg-[#01a9ac]'
                                                    }`}
                                                >
                                                    {role.is_system ? 'Sistem' : 'Kustom'}
                                                </span>
                                            </div>
                                            <p className="mt-1 mb-0 text-[12px] text-[var(--text-muted)]">
                                                <code>{role.slug}</code> · {role.user_count} admin
                                            </p>
                                        </div>
                                        <span className="shrink-0 rounded-[10px] bg-[#0ac282]/15 px-2 py-0.5 text-[11px] font-semibold text-[#0ac282]">
                                            {role.permission_ids.length} izin
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </AdmintyCard>
                </div>

                {/* Right Permission Matrix Editor */}
                <div className="xl:col-span-8">
                    {selectedRole && (
                        <AdmintyCard
                            title={`Matriks Permission: ${selectedRole.name}`}
                            subtitle={
                                selectedRole.slug === 'super_admin'
                                    ? 'Super Admin memiliki seluruh izin sistem secara permanen.'
                                    : 'Centang izin granular yang diizinkan untuk role ini.'
                            }
                            topBorder="primary"
                            headerExtra={
                                !selectedRole.is_system ? (
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(selectedRole)}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe5d70] px-2.5 py-1 text-[12px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        <span>Hapus Role</span>
                                    </button>
                                ) : undefined
                            }
                        >
                            <form onSubmit={handleUpdate} noValidate className="space-y-6">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className="mb-1 block text-[13px] font-semibold">Nama Role</label>
                                        <input
                                            type="text"
                                            required
                                            value={editForm.data.name}
                                            onChange={(e) => editForm.setData('name', e.target.value)}
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                        />
                                        {editForm.errors.name && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {editForm.errors.name}
                                            </p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[13px] font-semibold">Deskripsi</label>
                                        <input
                                            type="text"
                                            value={editForm.data.description}
                                            onChange={(e) => editForm.setData('description', e.target.value)}
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    {groupedPermissions.map(([groupName, items]) => {
                                        const allChecked = items.every((i) =>
                                            editForm.data.permission_ids.includes(i.id),
                                        );
                                        const isLockedSuperAdmin = selectedRole.slug === 'super_admin';

                                        return (
                                            <div
                                                key={groupName}
                                                className="rounded-[4px] border border-[var(--border-default)]"
                                            >
                                                <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--surface-canvas)] px-4 py-2.5">
                                                    <span className="text-[13px] font-semibold text-[var(--text-heading)]">
                                                        {groupName}
                                                    </span>
                                                    {!isLockedSuperAdmin && (
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleGroupPermissions(items)}
                                                            className="cursor-pointer text-[12px] font-semibold text-[#01a9ac] hover:underline"
                                                        >
                                                            {allChecked ? 'Hapus Semua' : 'Pilih Semua'}
                                                        </button>
                                                    )}
                                                </div>

                                                <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
                                                    {items.map((perm) => {
                                                        const checked =
                                                            isLockedSuperAdmin ||
                                                            editForm.data.permission_ids.includes(perm.id);
                                                        return (
                                                            <ToggleRow
                                                                key={perm.id}
                                                                size="sm"
                                                                disabled={isLockedSuperAdmin}
                                                                checked={checked}
                                                                onChange={() => toggleEditPermission(perm.id)}
                                                                label={perm.label}
                                                                description={
                                                                    <>
                                                                        <code>{perm.key}</code>
                                                                        {perm.description
                                                                            ? ` — ${perm.description}`
                                                                            : ''}
                                                                    </>
                                                                }
                                                                className="rounded p-2 hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                                                            />
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="flex items-center justify-between border-t border-[var(--border-default)] pt-4">
                                    <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
                                        <ShieldCheck className="h-4 w-4 text-[#0ac282]" />
                                        <span>
                                            Total terpilih: <strong>{editForm.data.permission_ids.length}</strong> dari{' '}
                                            {permissions.length} izin
                                        </span>
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={editForm.processing}
                                        className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:opacity-60"
                                    >
                                        <Save className="h-4 w-4" />
                                        <span>{editForm.processing ? 'Menyimpan...' : 'Simpan Matriks Izin'}</span>
                                    </button>
                                </div>
                            </form>
                        </AdmintyCard>
                    )}
                </div>
            </div>

            {/* Modal Buat Role Kustom */}
            <AppModal
                open={createModalOpen}
                onClose={() => setCreateModalOpen(false)}
                title="Buat Role Kustom Baru"
                size="sm"
            >
                <form onSubmit={handleCreate} noValidate className="space-y-4">
                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Slug Role</label>
                        <input
                            type="text"
                            required
                            value={createForm.data.slug}
                            onChange={(e) => createForm.setData('slug', e.target.value)}
                            placeholder="contoh: helpdesk_spmb"
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                        {createForm.errors.slug && (
                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{createForm.errors.slug}</p>
                        )}
                    </div>
                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Nama Tampilan</label>
                        <input
                            type="text"
                            required
                            value={createForm.data.name}
                            onChange={(e) => createForm.setData('name', e.target.value)}
                            placeholder="Helpdesk SPMB"
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                        {createForm.errors.name && (
                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{createForm.errors.name}</p>
                        )}
                    </div>
                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Deskripsi</label>
                        <textarea
                            rows={3}
                            value={createForm.data.description}
                            onChange={(e) => createForm.setData('description', e.target.value)}
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                    </div>
                    <div className="flex justify-end gap-2.5 border-t border-[var(--border-default)] pt-4">
                        <button
                            type="button"
                            onClick={() => setCreateModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={createForm.processing}
                            className="cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            {createForm.processing ? 'Membuat...' : 'Buat Role'}
                        </button>
                    </div>
                </form>
            </AppModal>
        </>
    );
}
