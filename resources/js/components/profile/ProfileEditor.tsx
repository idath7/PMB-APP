import { router, useForm, usePage } from '@inertiajs/react';
import { Camera, Eye, EyeOff, KeyRound, Lock, Save, Shield, Trash2, User as UserIcon, ZoomIn } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { readUrlEnumParam, useLastViewQuerySync } from '../../hooks/useLastViewQuery';
import { useDateFormat } from '../../lib/datetime';
import type { SharedProps } from '../../types/spmb';
import { AppModal } from '../ui/AppModal';
import { AvatarCropperModal } from '../ui/AvatarCropperModal';
import { useConfirm } from '../ui/ConfirmDialog';
import { CustomSelect } from '../ui/CustomSelect';
import { DateInput } from '../ui/DateInput';
import { NumericInput } from '../ui/NumericInput';
import { useToast } from '../ui/ToastProvider';

export interface ProfileViewData {
    id: number;
    name: string;
    email: string;
    has_real_email: boolean;
    phone: string | null;
    nip: string | null;
    previous_school_name: string | null;
    birth_place: string | null;
    birth_date: string | null;
    gender: string | null;
    address: string | null;
    nisn: string | null;
    avatar_url: string | null;
    user_type: string;
    is_super_admin: boolean;
    is_active: boolean;
    last_login_at: string | null;
    created_at: string;
    roles: string[];
    scoped_majors: string[];
    nisn_locked: boolean;
    registration_status: string | null;
    registration_number: string | null;
}

interface ProfileEditorProps {
    profile: ProfileViewData;
    variant: 'admin' | 'applicant';
    baseUrl: '/admin/profile' | '/portal/profile';
}

function getInitials(name: string): string {
    return (name || 'U')
        .split(' ')
        .map((part) => part[0] ?? '')
        .slice(0, 2)
        .join('')
        .toUpperCase();
}

export function ProfileEditor({ profile, variant, baseUrl }: ProfileEditorProps) {
    const page = usePage<SharedProps>();
    const confirm = useConfirm();
    const toast = useToast();
    const { formatDateTime } = useDateFormat();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [activeTab, setActiveTab] = useState<'biodata' | 'password'>(() =>
        readUrlEnumParam('tab', ['biodata', 'password'] as const, 'biodata'),
    );

    useEffect(() => {
        const nextTab = readUrlEnumParam('tab', ['biodata', 'password'] as const, 'biodata');
        setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    }, [page.url]);

    useLastViewQuerySync({ tab: activeTab === 'biodata' ? null : activeTab }, { audience: variant });
    const [cropSrc, setCropSrc] = useState<string | null>(null);
    const [cropFileName, setCropFileName] = useState('avatar.jpg');
    const [cropOpen, setCropOpen] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);
    const [showCurrentPwd, setShowCurrentPwd] = useState(false);
    const [showNewPwd, setShowNewPwd] = useState(false);

    useEffect(() => {
        return () => {
            if (cropSrc) {
                URL.revokeObjectURL(cropSrc);
            }
        };
    }, [cropSrc]);

    const bioForm = useForm({
        name: profile.name,
        email: profile.email,
        phone: profile.phone ?? '',
        nip: profile.nip ?? '',
        previous_school_name: profile.previous_school_name ?? '',
        nisn: profile.nisn ?? '',
        birth_place: profile.birth_place ?? '',
        birth_date: profile.birth_date ?? '',
        gender: profile.gender ?? '',
        address: profile.address ?? '',
    });

    const pwdForm = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    function handlePickPhoto(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            toast.error('Pilih file gambar JPG, PNG, atau WEBP yang valid.');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            toast.error('Ukuran file foto maksimal 5 MB sebelum dipotong.');
            return;
        }

        if (cropSrc) {
            URL.revokeObjectURL(cropSrc);
        }
        const url = URL.createObjectURL(file);
        setCropSrc(url);
        setCropFileName(file.name);
        setCropOpen(true);
    }

    function handleSaveCroppedAvatar(croppedFile: File) {
        setUploadingAvatar(true);
        router.post(
            `${baseUrl}/avatar`,
            { avatar: croppedFile },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setCropOpen(false);
                    if (cropSrc) {
                        URL.revokeObjectURL(cropSrc);
                        setCropSrc(null);
                    }
                },
                onFinish: () => setUploadingAvatar(false),
            },
        );
    }

    async function handleDeleteAvatar() {
        const ok = await confirm({
            title: 'Hapus Foto Profil',
            message: 'Foto profil Anda akan dihapus dan diganti kembali dengan inisial nama.',
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`${baseUrl}/avatar`, { preserveScroll: true });
    }

    function handleBioSubmit(event: FormEvent) {
        event.preventDefault();
        bioForm.put(baseUrl, { preserveScroll: true });
    }

    function handlePasswordSubmit(event: FormEvent) {
        event.preventDefault();
        pwdForm.put(`${baseUrl}/password`, {
            preserveScroll: true,
            onSuccess: () => pwdForm.reset(),
        });
    }

    const isAdmin = variant === 'admin';
    const roleLabel = isAdmin
        ? profile.is_super_admin
            ? 'Super Admin'
            : profile.roles[0] || 'Panitia SPMB'
        : 'Calon Murid';

    return (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Summary & Interactive Avatar Card */}
            <div className="lg:col-span-4">
                <div
                    className="overflow-hidden rounded-[5px] bg-[var(--surface-card)]"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="h-24 bg-gradient-to-r from-[#404E67] to-[#01a9ac] sm:h-28" />
                    <div className="-mt-20 flex flex-col items-center px-5 pb-5 text-center sm:-mt-24">
                        <div className="relative">
                            {profile.avatar_url ? (
                                <button
                                    type="button"
                                    onClick={() => setPreviewOpen(true)}
                                    aria-label="Lihat foto profil lebih besar"
                                    title="Klik untuk melihat foto profil lebih besar"
                                    className="group relative flex h-40 w-40 cursor-pointer items-center justify-center overflow-hidden rounded-full border-[5px] border-[var(--surface-card)] bg-[#01a9ac] shadow-lg transition-transform duration-200 hover:scale-[1.02] sm:h-48 sm:w-48"
                                >
                                    <img
                                        src={profile.avatar_url}
                                        alt={profile.name}
                                        className="h-full w-full object-cover"
                                    />
                                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition-all duration-200 group-hover:bg-black/28 group-hover:opacity-100">
                                        <ZoomIn className="h-7 w-7 drop-shadow" />
                                    </span>
                                </button>
                            ) : (
                                <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-full border-[5px] border-[var(--surface-card)] bg-[#01a9ac] text-[44px] font-bold text-white shadow-lg sm:h-48 sm:w-48 sm:text-[54px]">
                                    <span>{getInitials(profile.name)}</span>
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                aria-label="Ganti foto profil"
                                title="Ganti foto profil"
                                className="absolute right-1.5 bottom-1.5 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-[3px] border-[var(--surface-card)] bg-[#01a9ac] text-white shadow-md transition-colors hover:bg-[#018e91]"
                            >
                                <Camera className="h-4 w-4" />
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={handlePickPhoto}
                                className="hidden"
                            />
                        </div>

                        <h2 className="mt-3 mb-0.5 text-[16px] font-bold text-[var(--text-heading)]">{profile.name}</h2>
                        <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#01a9ac]/12 px-2 py-0.5 text-[11px] font-semibold text-[#01a9ac]">
                            <Shield className="h-3 w-3" />
                            <span>{roleLabel}</span>
                        </span>

                        {isAdmin && profile.nip && (
                            <p className="mt-1.5 mb-0 font-mono text-[11.5px] text-[var(--text-muted)]">
                                NIP: {profile.nip}
                            </p>
                        )}
                        {!isAdmin && profile.registration_number && (
                            <p className="mt-1.5 mb-0 font-mono text-[11.5px] text-[var(--text-muted)]">
                                No. Daftar: {profile.registration_number}
                            </p>
                        )}

                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-[#018e91]"
                            >
                                <Camera className="h-3.5 w-3.5" />
                                <span>{profile.avatar_url ? 'Ganti & Crop Foto' : 'Unggah Foto'}</span>
                            </button>
                            {profile.avatar_url && (
                                <button
                                    type="button"
                                    onClick={() => void handleDeleteAvatar()}
                                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe5d70] px-2.5 py-1 text-[12px] font-semibold text-[#fe5d70] transition-colors hover:bg-[#fe5d70] hover:text-white"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Hapus</span>
                                </button>
                            )}
                        </div>
                        <p className="mt-2 mb-0 text-[11px] text-[var(--text-muted)]">
                            JPG, PNG, atau WEBP · Bisa digeser, di-zoom, & dipotong 1:1.
                        </p>

                        <div className="mt-4 w-full space-y-2 border-t border-[var(--border-default)] pt-4 text-left text-[12px]">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-muted)]">Status Akun</span>
                                <span
                                    className={`rounded-[3px] px-2 py-0.5 text-[10.5px] font-bold text-white ${
                                        profile.is_active ? 'bg-[#0ac282]' : 'bg-[#fe5d70]'
                                    }`}
                                >
                                    {profile.is_active ? 'Aktif' : 'Nonaktif'}
                                </span>
                            </div>
                            {isAdmin && profile.roles.length > 0 && (
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-[var(--text-muted)]">Peran</span>
                                    <span className="text-right font-semibold text-[var(--text-heading)]">
                                        {profile.roles.join(', ')}
                                    </span>
                                </div>
                            )}
                            {isAdmin && profile.scoped_majors.length > 0 && (
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-[var(--text-muted)]">Cakupan Jurusan</span>
                                    <span className="text-right font-semibold text-[var(--text-heading)]">
                                        {profile.scoped_majors.join(', ')}
                                    </span>
                                </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-muted)]">Login Terakhir</span>
                                <span className="text-right font-medium text-[var(--text-heading)]">
                                    {profile.last_login_at ? formatDateTime(profile.last_login_at) : '—'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-muted)]">Terdaftar Sejak</span>
                                <span className="text-right font-medium text-[var(--text-heading)]">
                                    {formatDateTime(profile.created_at)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Right Tabbed Form Card */}
            <div className="lg:col-span-8">
                <div className="rounded-[5px] bg-[var(--surface-card)]" style={{ boxShadow: 'var(--shadow-card)' }}>
                    <div className="flex overflow-x-auto border-b border-[var(--border-default)] px-2 sm:px-4">
                        <button
                            type="button"
                            onClick={() => setActiveTab('biodata')}
                            className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 px-4 py-3 text-[13px] font-semibold transition-colors ${
                                activeTab === 'biodata'
                                    ? 'text-[#01a9ac]'
                                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                            }`}
                        >
                            <UserIcon className="h-4 w-4" />
                            <span>Biodata Diri</span>
                            {activeTab === 'biodata' && (
                                <span className="absolute right-0 bottom-0 left-0 h-[3px] bg-[#01a9ac]" />
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('password')}
                            className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 px-4 py-3 text-[13px] font-semibold transition-colors ${
                                activeTab === 'password'
                                    ? 'text-[#01a9ac]'
                                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                            }`}
                        >
                            <KeyRound className="h-4 w-4" />
                            <span>Ubah Kata Sandi</span>
                            {activeTab === 'password' && (
                                <span className="absolute right-0 bottom-0 left-0 h-[3px] bg-[#01a9ac]" />
                            )}
                        </button>
                    </div>

                    <div className="p-5 sm:p-6">
                        {activeTab === 'biodata' ? (
                            <form onSubmit={handleBioSubmit} noValidate className="space-y-4">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div className="sm:col-span-2">
                                        <label
                                            htmlFor="prof-name"
                                            className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Nama Lengkap <span className="text-[#fe5d70]">*</span>
                                        </label>
                                        <input
                                            id="prof-name"
                                            type="text"
                                            value={bioForm.data.name}
                                            onChange={(e) => bioForm.setData('name', e.target.value)}
                                            className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] ${
                                                bioForm.errors.name
                                                    ? 'border-[#fe5d70]'
                                                    : 'border-[var(--border-input)]'
                                            }`}
                                        />
                                        {bioForm.errors.name && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {bioForm.errors.name}
                                            </p>
                                        )}
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="prof-email"
                                            className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Alamat Email{' '}
                                            {isAdmin ? (
                                                <span className="text-[#fe5d70]">*</span>
                                            ) : (
                                                <span className="font-normal text-[var(--text-muted)]">(Opsional)</span>
                                            )}
                                        </label>
                                        <input
                                            id="prof-email"
                                            type="email"
                                            value={bioForm.data.email}
                                            onChange={(e) => bioForm.setData('email', e.target.value)}
                                            placeholder={
                                                isAdmin ? 'panitia@sekolah.sch.id' : 'Kosongkan jika tidak ada'
                                            }
                                            className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] ${
                                                bioForm.errors.email
                                                    ? 'border-[#fe5d70]'
                                                    : 'border-[var(--border-input)]'
                                            }`}
                                        />
                                        {bioForm.errors.email && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {bioForm.errors.email}
                                            </p>
                                        )}
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="prof-phone"
                                            className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Nomor WhatsApp
                                        </label>
                                        <NumericInput
                                            id="prof-phone"
                                            maxLength={15}
                                            value={bioForm.data.phone}
                                            onChange={(val) => bioForm.setData('phone', val)}
                                            placeholder="081234567890"
                                            className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] ${
                                                bioForm.errors.phone
                                                    ? 'border-[#fe5d70]'
                                                    : 'border-[var(--border-input)]'
                                            }`}
                                        />
                                        {bioForm.errors.phone && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {bioForm.errors.phone}
                                            </p>
                                        )}
                                    </div>

                                    {isAdmin ? (
                                        <div>
                                            <label
                                                htmlFor="prof-nip"
                                                className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                            >
                                                NIP / ID Pegawai
                                            </label>
                                            <NumericInput
                                                id="prof-nip"
                                                maxLength={20}
                                                value={bioForm.data.nip}
                                                onChange={(val) => bioForm.setData('nip', val)}
                                                placeholder="Hanya angka (opsional)"
                                                className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] px-3 py-2 font-mono text-[13px] outline-none focus:border-[#01a9ac] ${
                                                    bioForm.errors.nip
                                                        ? 'border-[#fe5d70]'
                                                        : 'border-[var(--border-input)]'
                                                }`}
                                            />
                                            {bioForm.errors.nip && (
                                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                    {bioForm.errors.nip}
                                                </p>
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <div>
                                                <label
                                                    htmlFor="prof-school"
                                                    className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                                >
                                                    Asal Sekolah
                                                </label>
                                                <input
                                                    id="prof-school"
                                                    type="text"
                                                    value={bioForm.data.previous_school_name}
                                                    onChange={(e) =>
                                                        bioForm.setData('previous_school_name', e.target.value)
                                                    }
                                                    placeholder="SMP / MTs asal"
                                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                                />
                                            </div>
                                            <div>
                                                <label
                                                    htmlFor="prof-nisn"
                                                    className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                                >
                                                    NISN (10 Digit)
                                                </label>
                                                <NumericInput
                                                    id="prof-nisn"
                                                    exactLength={10}
                                                    showCounter
                                                    disabled={profile.nisn_locked}
                                                    value={bioForm.data.nisn}
                                                    onChange={(val) => bioForm.setData('nisn', val)}
                                                    placeholder="10 digit angka"
                                                    className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60 ${
                                                        bioForm.errors.nisn
                                                            ? 'border-[#fe5d70]'
                                                            : 'border-[var(--border-input)]'
                                                    }`}
                                                />
                                                {profile.nisn_locked && (
                                                    <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                                        NISN terkunci setelah formulir dikirim. Hubungi panitia bila ada
                                                        koreksi.
                                                    </p>
                                                )}
                                                {bioForm.errors.nisn && (
                                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                        {bioForm.errors.nisn}
                                                    </p>
                                                )}
                                            </div>
                                        </>
                                    )}

                                    <div>
                                        <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]">
                                            Jenis Kelamin
                                        </label>
                                        <CustomSelect
                                            value={bioForm.data.gender}
                                            onChange={(val) => bioForm.setData('gender', val)}
                                            options={[
                                                { value: '', label: '— Belum Dipilih —' },
                                                { value: 'L', label: 'Laki-laki' },
                                                { value: 'P', label: 'Perempuan' },
                                            ]}
                                        />
                                        {bioForm.errors.gender && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {bioForm.errors.gender}
                                            </p>
                                        )}
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="prof-birth-place"
                                            className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Tempat Lahir
                                        </label>
                                        <input
                                            id="prof-birth-place"
                                            type="text"
                                            value={bioForm.data.birth_place}
                                            onChange={(e) => bioForm.setData('birth_place', e.target.value)}
                                            placeholder="Kota / Kabupaten"
                                            className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                        />
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="prof-birth-date"
                                            className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Tanggal Lahir
                                        </label>
                                        <DateInput
                                            id="prof-birth-date"
                                            invalid={Boolean(bioForm.errors.birth_date)}
                                            value={bioForm.data.birth_date}
                                            onChange={(iso) => bioForm.setData('birth_date', iso)}
                                            placeholder="Pilih tanggal lahir..."
                                            className="w-full"
                                            ariaLabel="Tanggal lahir"
                                        />
                                        {bioForm.errors.birth_date && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {bioForm.errors.birth_date}
                                            </p>
                                        )}
                                    </div>

                                    <div className="sm:col-span-2">
                                        <label
                                            htmlFor="prof-address"
                                            className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Alamat Lengkap
                                        </label>
                                        <textarea
                                            id="prof-address"
                                            rows={3}
                                            value={bioForm.data.address}
                                            onChange={(e) => bioForm.setData('address', e.target.value)}
                                            placeholder="Dusun/Jalan, RT/RW, Desa/Kelurahan, Kecamatan, Kabupaten"
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-end border-t border-[var(--border-default)] pt-4">
                                    <button
                                        type="submit"
                                        disabled={bioForm.processing}
                                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-65"
                                    >
                                        <Save className="h-4 w-4" />
                                        <span>{bioForm.processing ? 'Menyimpan...' : 'Simpan Biodata'}</span>
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <form onSubmit={handlePasswordSubmit} noValidate className="max-w-lg space-y-4">
                                <div className="rounded-[4px] border border-[#01a9ac]/30 border-l-[3px] border-l-[#01a9ac] bg-[#01a9ac]/[0.06] px-3.5 py-2.5 text-[12px] text-[var(--text-muted)]">
                                    <strong className="text-[#01a9ac]">Keamanan Kata Sandi:</strong> Gunakan minimal 8
                                    karakter kombinasi huruf dan angka.{' '}
                                    {isAdmin && 'Mengubah kata sandi otomatis mengeluarkan sesi pada perangkat lain.'}
                                </div>

                                <div>
                                    <label
                                        htmlFor="pwd-current"
                                        className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                    >
                                        Kata Sandi Saat Ini <span className="text-[#fe5d70]">*</span>
                                    </label>
                                    <div className="relative">
                                        <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                        <input
                                            id="pwd-current"
                                            type={showCurrentPwd ? 'text' : 'password'}
                                            autoComplete="current-password"
                                            value={pwdForm.data.current_password}
                                            onChange={(e) => pwdForm.setData('current_password', e.target.value)}
                                            placeholder="Masukkan kata sandi lama"
                                            className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-10 pl-9 text-[13px] outline-none focus:border-[#01a9ac] ${
                                                pwdForm.errors.current_password
                                                    ? 'border-[#fe5d70]'
                                                    : 'border-[var(--border-input)]'
                                            }`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowCurrentPwd((v) => !v)}
                                            aria-label={showCurrentPwd ? 'Sembunyikan sandi' : 'Lihat sandi'}
                                            className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[2px] text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
                                        >
                                            {showCurrentPwd ? (
                                                <EyeOff className="h-4 w-4" />
                                            ) : (
                                                <Eye className="h-4 w-4" />
                                            )}
                                        </button>
                                    </div>
                                    {pwdForm.errors.current_password && (
                                        <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                            {pwdForm.errors.current_password}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label
                                        htmlFor="pwd-new"
                                        className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                    >
                                        Kata Sandi Baru <span className="text-[#fe5d70]">*</span>
                                    </label>
                                    <div className="relative">
                                        <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                        <input
                                            id="pwd-new"
                                            type={showNewPwd ? 'text' : 'password'}
                                            autoComplete="new-password"
                                            value={pwdForm.data.password}
                                            onChange={(e) => pwdForm.setData('password', e.target.value)}
                                            placeholder="Minimal 8 karakter"
                                            className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-10 pl-9 text-[13px] outline-none focus:border-[#01a9ac] ${
                                                pwdForm.errors.password
                                                    ? 'border-[#fe5d70]'
                                                    : 'border-[var(--border-input)]'
                                            }`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowNewPwd((v) => !v)}
                                            aria-label={showNewPwd ? 'Sembunyikan sandi' : 'Lihat sandi'}
                                            className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[2px] text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
                                        >
                                            {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                        </button>
                                    </div>
                                    {pwdForm.errors.password && (
                                        <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                            {pwdForm.errors.password}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label
                                        htmlFor="pwd-confirm"
                                        className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]"
                                    >
                                        Ulangi Kata Sandi Baru <span className="text-[#fe5d70]">*</span>
                                    </label>
                                    <div className="relative">
                                        <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                        <input
                                            id="pwd-confirm"
                                            type={showNewPwd ? 'text' : 'password'}
                                            autoComplete="new-password"
                                            value={pwdForm.data.password_confirmation}
                                            onChange={(e) => pwdForm.setData('password_confirmation', e.target.value)}
                                            placeholder="Ketik ulang kata sandi baru"
                                            className={`min-h-[40px] w-full rounded-[2px] border bg-[var(--surface-input)] py-2 pr-3 pl-9 text-[13px] outline-none focus:border-[#01a9ac] ${
                                                pwdForm.errors.password_confirmation
                                                    ? 'border-[#fe5d70]'
                                                    : 'border-[var(--border-input)]'
                                            }`}
                                        />
                                    </div>
                                    {pwdForm.errors.password_confirmation && (
                                        <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                            {pwdForm.errors.password_confirmation}
                                        </p>
                                    )}
                                </div>

                                <div className="flex justify-end border-t border-[var(--border-default)] pt-4">
                                    <button
                                        type="submit"
                                        disabled={pwdForm.processing}
                                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-65"
                                    >
                                        <KeyRound className="h-4 w-4" />
                                        <span>{pwdForm.processing ? 'Memperbarui...' : 'Perbarui Kata Sandi'}</span>
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            </div>

            <AppModal
                open={previewOpen && Boolean(profile.avatar_url)}
                onClose={() => setPreviewOpen(false)}
                title={`Foto Profil — ${profile.name}`}
                subtitle={roleLabel}
                size="sm"
                closeOnBackdrop
                footer={
                    <div className="flex flex-wrap justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setPreviewOpen(false);
                                fileInputRef.current?.click();
                            }}
                            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            <Camera className="h-3.5 w-3.5" />
                            <span>Ganti & Crop Foto</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setPreviewOpen(false)}
                            className="inline-flex min-h-[36px] cursor-pointer items-center rounded-[2px] border border-[var(--border-default)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--text-primary)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                        >
                            Tutup
                        </button>
                    </div>
                }
            >
                {profile.avatar_url && (
                    <div className="flex justify-center py-2">
                        <img
                            src={profile.avatar_url}
                            alt={profile.name}
                            className="aspect-square w-full max-w-[360px] rounded-[8px] border border-[var(--border-default)] object-cover shadow-md"
                        />
                    </div>
                )}
            </AppModal>

            <AvatarCropperModal
                open={cropOpen}
                imageSrc={cropSrc}
                fileName={cropFileName}
                saving={uploadingAvatar}
                onClose={() => {
                    if (!uploadingAvatar) {
                        setCropOpen(false);
                    }
                }}
                onConfirm={handleSaveCroppedAvatar}
            />
        </div>
    );
}
