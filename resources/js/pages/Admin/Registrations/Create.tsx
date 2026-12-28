import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2, Save, Shield, UserPlus } from 'lucide-react';
import { useMemo } from 'react';
import type { FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { DynamicCustomFields } from '../../../components/spmb/DynamicCustomFields';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DateInput } from '../../../components/ui/DateInput';
import { NumericInput } from '../../../components/ui/NumericInput';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';
import { useDateFormat } from '../../../lib/datetime';
import type { CustomFieldValues, FormConfigData, FormFieldItem, SharedProps } from '../../../types/spmb';

interface WaveOption {
    id: number;
    name: string;
    status: string;
    registration_start_date: string;
    registration_end_date: string;
}

interface TrackOption {
    id: number;
    code: string;
    name: string;
    max_major_choices: number;
    wave_ids?: number[];
}

interface MajorOption {
    id: number;
    code: string;
    name: string;
    total_quota: number;
}

interface ManualCreateProps {
    activeYear: { id: number; name: string } | null;
    waves: WaveOption[];
    tracks: TrackOption[];
    majors: MajorOption[];
    formFields: FormFieldItem[];
    formConfig?: FormConfigData;
    scopedMajorIds: number[] | null;
    canDirectVerify: boolean;
    canDirectAccept?: boolean;
}

export default function RegistrationManualCreate({
    activeYear,
    waves,
    tracks,
    majors,
    formFields,
    formConfig,
    scopedMajorIds,
    canDirectVerify,
    canDirectAccept = false,
}: ManualCreateProps) {
    const page = usePage<SharedProps>();
    const admissionCfg = page.props.school.admission_config;
    const majorSelectionEnabled = admissionCfg?.major_selection_enabled ?? true;
    const isAutoAccept = admissionCfg?.flow_mode === 'auto_accept';
    const allowDirectAccept = canDirectAccept || canDirectVerify;
    const { formatDateRange } = useDateFormat();
    const defaultWave = waves.find((w) => w.status === 'open') ?? waves[0];
    const initialWaveTracks = tracks.filter(
        (t) => !t.wave_ids || t.wave_ids.length === 0 || (defaultWave ? t.wave_ids.includes(defaultWave.id) : true),
    );

    const fieldConfigMap = useMemo(() => {
        const map = new Map<string, FormFieldItem>();
        for (const f of formFields) {
            map.set(f.field_key, f);
        }
        return map;
    }, [formFields]);

    const isFieldVisible = (key: string) => fieldConfigMap.get(key)?.is_visible ?? true;
    const isFieldRequired = (key: string) =>
        Boolean(fieldConfigMap.get(key)?.is_visible && fieldConfigMap.get(key)?.is_required);
    const fieldLabel = (key: string, fallback: string) => fieldConfigMap.get(key)?.label ?? fallback;
    const fieldPlaceholder = (key: string, fallback: string) => fieldConfigMap.get(key)?.placeholder || fallback;
    const fieldHelp = (key: string) => fieldConfigMap.get(key)?.help_text || null;

    const form = useForm<{
        wave_id: number;
        track_id: number;
        major_ids: number[];
        full_name: string;
        nisn: string;
        nik: string;
        gender: string;
        birth_place: string;
        birth_date: string;
        religion: string;
        phone_wa: string;
        address_full: string;
        previous_school_name: string;
        previous_school_npsn: string;
        graduation_year: number | null;
        father_name: string;
        father_phone: string;
        father_job: string;
        mother_name: string;
        mother_phone: string;
        mother_job: string;
        guardian_name: string;
        guardian_phone: string;
        applicant_email: string;
        initial_password: string;
        initial_status: string;
        send_whatsapp: boolean;
        custom_fields: CustomFieldValues;
    }>({
        wave_id: defaultWave?.id ?? 0,
        track_id: initialWaveTracks[0]?.id ?? tracks[0]?.id ?? 0,
        major_ids: majorSelectionEnabled && majors[0] ? [majors[0].id] : [],
        full_name: '',
        nisn: '',
        nik: '',
        gender: 'L',
        birth_place: '',
        birth_date: '',
        religion: 'Islam',
        phone_wa: '',
        address_full: '',
        previous_school_name: '',
        previous_school_npsn: '',
        graduation_year: new Date().getFullYear(),
        father_name: '',
        father_phone: '',
        father_job: '',
        mother_name: '',
        mother_phone: '',
        mother_job: '',
        guardian_name: '',
        guardian_phone: '',
        applicant_email: '',
        initial_password: '',
        initial_status: isAutoAccept && allowDirectAccept ? 'accepted' : 'submitted',
        send_whatsapp: true,
        custom_fields: {},
    });

    const availableTracks = useMemo(
        () => tracks.filter((t) => !t.wave_ids || t.wave_ids.length === 0 || t.wave_ids.includes(form.data.wave_id)),
        [tracks, form.data.wave_id],
    );

    const selectedTrack = useMemo(
        () => availableTracks.find((t) => t.id === form.data.track_id) ?? availableTracks[0] ?? null,
        [availableTracks, form.data.track_id],
    );

    function toggleMajor(majorId: number) {
        const maxChoices = Math.max(1, selectedTrack?.max_major_choices ?? 1);
        const current = form.data.major_ids;
        if (current.includes(majorId)) {
            form.setData(
                'major_ids',
                current.filter((id) => id !== majorId),
            );
            return;
        }
        if (current.length >= maxChoices) {
            form.setData('major_ids', [...current.slice(0, maxChoices - 1), majorId]);
        } else {
            form.setData('major_ids', [...current, majorId]);
        }
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        form.post('/admin/registrations', { preserveScroll: true });
    }

    const customBySection = (section: string) =>
        formFields.filter((f) => !f.is_system && f.is_visible && f.section === section);

    const anyExtraCustom = customBySection('tambahan').length > 0;

    return (
        <>
            <Head title="Input Manual Siswa Baru" />
            <PageHeader
                title="Input Manual Calon Murid Baru (Panitia)"
                description={`Pendaftaran langsung di loket sekolah${activeYear ? ` · Tahun Ajaran ${activeYear.name}` : ''}`}
                icon={<UserPlus className="h-6 w-6" />}
                iconBgClass="bg-[#0ac282]"
                breadcrumbs={[
                    { label: 'Operasional SPMB' },
                    { label: 'Verifikasi Pendaftar', href: '/admin/registrations' },
                    { label: 'Input Manual' },
                ]}
                actions={
                    <Link
                        href="/admin/registrations"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-2 text-[13px] font-semibold hover:border-[#01a9ac] hover:text-[#01a9ac]"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Kembali ke Daftar</span>
                    </Link>
                }
            />

            {scopedMajorIds && scopedMajorIds.length > 0 && (
                <div className="mb-5 flex items-center gap-2.5 rounded-[5px] border-l-4 border-[#01a9ac] bg-[var(--surface-card)] px-4 py-3 text-[13px] shadow-sm">
                    <Shield className="h-4 w-4 shrink-0 text-[#01a9ac]" />
                    <span>
                        Mode <strong>Operator Jurusan</strong> aktif — hanya jurusan sesuai cakupan role Anda yang dapat
                        dipilih.
                    </span>
                </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-6">
                {/* 1. Gelombang, Jalur & Jurusan */}
                <AdmintyCard
                    title={
                        majorSelectionEnabled && majors.length > 0
                            ? '1. Pilihan Gelombang, Jalur & Jurusan'
                            : '1. Pilihan Gelombang & Jalur'
                    }
                    subtitle={
                        majorSelectionEnabled && majors.length > 0
                            ? 'Pilih gelombang, jalur pendaftaran, dan pilihan jurusan calon murid'
                            : 'Pilih gelombang dan jalur pendaftaran calon murid'
                    }
                    topBorder="primary"
                >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-semibold">Gelombang Pendaftaran *</label>
                            <CustomSelect
                                value={String(form.data.wave_id)}
                                onChange={(val) => {
                                    const nextWaveId = Number(val);
                                    const nextTracks = tracks.filter(
                                        (t) =>
                                            !t.wave_ids || t.wave_ids.length === 0 || t.wave_ids.includes(nextWaveId),
                                    );
                                    const stillValid = nextTracks.some((t) => t.id === form.data.track_id);
                                    const nextTrack = stillValid
                                        ? nextTracks.find((t) => t.id === form.data.track_id)
                                        : nextTracks[0];
                                    const maxC = Math.max(1, nextTrack?.max_major_choices ?? 1);
                                    form.setData((prev) => ({
                                        ...prev,
                                        wave_id: nextWaveId,
                                        track_id: nextTrack?.id ?? 0,
                                        major_ids: prev.major_ids.slice(0, maxC),
                                    }));
                                }}
                                options={waves.map((w) => ({
                                    value: String(w.id),
                                    label: `${w.name} (${formatDateRange(w.registration_start_date, w.registration_end_date)})`,
                                }))}
                            />
                            {form.errors.wave_id && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.wave_id}</p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-semibold">Jalur Pendaftaran *</label>
                            <CustomSelect
                                value={String(form.data.track_id)}
                                onChange={(val) => {
                                    const nextId = Number(val);
                                    const nextTrack = availableTracks.find((t) => t.id === nextId);
                                    const maxC = Math.max(1, nextTrack?.max_major_choices ?? 1);
                                    form.setData((prev) => ({
                                        ...prev,
                                        track_id: nextId,
                                        major_ids: prev.major_ids.slice(0, maxC),
                                    }));
                                }}
                                options={availableTracks.map((t) => ({
                                    value: String(t.id),
                                    label: majorSelectionEnabled
                                        ? `${t.name} (Maks ${t.max_major_choices} pilihan)`
                                        : t.name,
                                }))}
                            />
                            {form.errors.track_id && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.track_id}</p>
                            )}
                        </div>
                    </div>

                    {majorSelectionEnabled && majors.length > 0 && (
                        <div className="mt-5">
                            <label className="mb-2 block text-[13px] font-semibold">
                                Pilihan Jurusan (Maks {selectedTrack?.max_major_choices ?? 1} pilihan — klik berurutan)
                                {majors.length > 1 ? ' *' : ''}
                            </label>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                {majors.map((major) => {
                                    const priorityIdx = form.data.major_ids.indexOf(major.id);
                                    const selected = priorityIdx >= 0;
                                    return (
                                        <button
                                            key={major.id}
                                            type="button"
                                            onClick={() => toggleMajor(major.id)}
                                            className={`flex min-h-[54px] cursor-pointer items-center justify-between gap-2 rounded-[4px] border p-3 text-left transition-colors ${
                                                selected
                                                    ? 'border-[#01a9ac] bg-[#01a9ac]/10'
                                                    : 'border-[var(--border-default)] hover:border-[#01a9ac]/60'
                                            }`}
                                        >
                                            <div className="min-w-0">
                                                <div className="truncate text-[13px] font-bold text-[var(--text-heading)]">
                                                    {major.code} — {major.name}
                                                </div>
                                                <div className="text-[11px] text-[var(--text-muted)]">
                                                    Kuota {major.total_quota} kursi
                                                </div>
                                            </div>
                                            {selected && (
                                                <span className="shrink-0 rounded-full bg-[#01a9ac] px-2.5 py-0.5 text-[11px] font-bold text-white">
                                                    #{priorityIdx + 1}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                            {form.errors.major_ids && (
                                <p className="mt-1.5 mb-0 text-[12px] text-[#fe5d70]">{form.errors.major_ids}</p>
                            )}
                        </div>
                    )}
                </AdmintyCard>

                {/* 2. Biodata & Asal Sekolah */}
                <AdmintyCard
                    title={`2. ${formConfig?.section_biodata_title || 'Biodata Calon Murid'} & ${formConfig?.section_asal_sekolah_title || 'Asal Sekolah'}`}
                    topBorder="info"
                >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        <div className="lg:col-span-2">
                            <label className="mb-1 block text-[13px] font-semibold">
                                {fieldLabel('full_name', 'Nama Lengkap')} *
                            </label>
                            <input
                                type="text"
                                required
                                value={form.data.full_name}
                                onChange={(e) => form.setData('full_name', e.target.value)}
                                placeholder="Sesuai Ijazah / Kartu Keluarga"
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.full_name && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.full_name}</p>
                            )}
                        </div>

                        {isFieldVisible('nisn') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('nisn', 'NISN')} {isFieldRequired('nisn') ? '*' : '(Opsional)'}
                                </label>
                                <NumericInput
                                    required={isFieldRequired('nisn')}
                                    exactLength={10}
                                    showCounter
                                    value={form.data.nisn}
                                    onChange={(digits) => form.setData('nisn', digits)}
                                    placeholder={fieldPlaceholder('nisn', '10 digit angka NISN')}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                                {form.errors.nisn && (
                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.nisn}</p>
                                )}
                            </div>
                        )}

                        {isFieldVisible('nik') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('nik', 'NIK')} {isFieldRequired('nik') ? '*' : ''}
                                </label>
                                <NumericInput
                                    required={isFieldRequired('nik')}
                                    exactLength={16}
                                    showCounter
                                    value={form.data.nik}
                                    onChange={(digits) => form.setData('nik', digits)}
                                    placeholder="16 digit angka NIK"
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                                {form.errors.nik && (
                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.nik}</p>
                                )}
                            </div>
                        )}

                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Jenis Kelamin *</label>
                            <CustomSelect
                                value={form.data.gender}
                                onChange={(val) => form.setData('gender', val)}
                                options={[
                                    { value: 'L', label: 'Laki-laki' },
                                    { value: 'P', label: 'Perempuan' },
                                ]}
                            />
                            {form.errors.gender && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.gender}</p>
                            )}
                        </div>

                        {isFieldVisible('religion') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('religion', 'Agama')} {isFieldRequired('religion') ? '*' : ''}
                                </label>
                                <CustomSelect
                                    value={form.data.religion}
                                    onChange={(val) => form.setData('religion', val)}
                                    options={[
                                        { value: 'Islam', label: 'Islam' },
                                        { value: 'Kristen', label: 'Kristen' },
                                        { value: 'Katolik', label: 'Katolik' },
                                        { value: 'Hindu', label: 'Hindu' },
                                        { value: 'Buddha', label: 'Buddha' },
                                        { value: 'Konghucu', label: 'Konghucu' },
                                    ]}
                                />
                            </div>
                        )}

                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Tempat Lahir *</label>
                            <input
                                type="text"
                                required
                                value={form.data.birth_place}
                                onChange={(e) => form.setData('birth_place', e.target.value)}
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.birth_place && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.birth_place}</p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Tanggal Lahir</label>
                            <DateInput
                                value={form.data.birth_date}
                                onChange={(iso) => form.setData('birth_date', iso)}
                            />
                            {form.errors.birth_date && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.birth_date}</p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Nomor WhatsApp Aktif *</label>
                            <NumericInput
                                required
                                maxLength={15}
                                value={form.data.phone_wa}
                                onChange={(digits) => form.setData('phone_wa', digits)}
                                placeholder="0812xxxxxxxx (angka saja)"
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.phone_wa && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.phone_wa}</p>
                            )}
                        </div>

                        <div className="md:col-span-2 lg:col-span-3">
                            <label className="mb-1 block text-[13px] font-semibold">Alamat Lengkap *</label>
                            <textarea
                                rows={2}
                                required
                                value={form.data.address_full}
                                onChange={(e) => form.setData('address_full', e.target.value)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.address_full && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.address_full}</p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">
                                {fieldLabel('previous_school_name', 'Asal Sekolah (SMP/MTs)')} *
                            </label>
                            <input
                                type="text"
                                required
                                value={form.data.previous_school_name}
                                onChange={(e) => form.setData('previous_school_name', e.target.value)}
                                placeholder={fieldPlaceholder('previous_school_name', 'Contoh: Nama SMP/MTs asal')}
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {fieldHelp('previous_school_name') && (
                                <p className="mt-1 mb-0 text-[11.5px] text-[var(--text-muted)]">
                                    {fieldHelp('previous_school_name')}
                                </p>
                            )}
                            {form.errors.previous_school_name && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                    {form.errors.previous_school_name}
                                </p>
                            )}
                        </div>

                        {isFieldVisible('previous_school_npsn') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('previous_school_npsn', 'NPSN Sekolah Asal')}{' '}
                                    {isFieldRequired('previous_school_npsn') ? '*' : ''}
                                </label>
                                <NumericInput
                                    required={isFieldRequired('previous_school_npsn')}
                                    exactLength={8}
                                    showCounter
                                    value={form.data.previous_school_npsn}
                                    onChange={(digits) => form.setData('previous_school_npsn', digits)}
                                    placeholder="8 digit angka NPSN"
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                                {form.errors.previous_school_npsn && (
                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                        {form.errors.previous_school_npsn}
                                    </p>
                                )}
                            </div>
                        )}

                        {isFieldVisible('graduation_year') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('graduation_year', 'Tahun Lulus')}{' '}
                                    {isFieldRequired('graduation_year') ? '*' : ''}
                                </label>
                                <NumericInput
                                    required={isFieldRequired('graduation_year')}
                                    exactLength={4}
                                    showCounter
                                    value={form.data.graduation_year ? String(form.data.graduation_year) : ''}
                                    onChange={(digits) =>
                                        form.setData('graduation_year', digits ? Number(digits) : null)
                                    }
                                    placeholder="2026"
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                                {form.errors.graduation_year && (
                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                        {form.errors.graduation_year}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    {(customBySection('biodata').length > 0 || customBySection('asal_sekolah').length > 0) && (
                        <div className="mt-5 border-t border-[var(--border-default)] pt-4">
                            <DynamicCustomFields
                                fields={[...customBySection('biodata'), ...customBySection('asal_sekolah')]}
                                values={form.data.custom_fields}
                                onChange={(k, v) =>
                                    form.setData('custom_fields', { ...form.data.custom_fields, [k]: v })
                                }
                            />
                        </div>
                    )}
                </AdmintyCard>

                {/* 3. Orang Tua / Wali */}
                <AdmintyCard
                    title={`3. ${formConfig?.section_orang_tua_title || 'Data Orang Tua / Wali'}`}
                    topBorder="warning"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        {isFieldVisible('father_name') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('father_name', 'Nama Ayah')} {isFieldRequired('father_name') ? '*' : ''}
                                </label>
                                <input
                                    type="text"
                                    required={isFieldRequired('father_name')}
                                    value={form.data.father_name}
                                    onChange={(e) => form.setData('father_name', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>
                        )}
                        {isFieldVisible('father_phone') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('father_phone', 'No. HP Ayah')}{' '}
                                    {isFieldRequired('father_phone') ? '*' : ''}
                                </label>
                                <NumericInput
                                    required={isFieldRequired('father_phone')}
                                    maxLength={15}
                                    value={form.data.father_phone}
                                    onChange={(digits) => form.setData('father_phone', digits)}
                                    placeholder="08xxxxxxxxxx"
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                                {form.errors.father_phone && (
                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.father_phone}</p>
                                )}
                            </div>
                        )}
                        {isFieldVisible('father_job') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('father_job', 'Pekerjaan Ayah')}{' '}
                                    {isFieldRequired('father_job') ? '*' : ''}
                                </label>
                                <input
                                    type="text"
                                    required={isFieldRequired('father_job')}
                                    value={form.data.father_job}
                                    onChange={(e) => form.setData('father_job', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>
                        )}
                        {isFieldVisible('mother_name') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('mother_name', 'Nama Ibu')} {isFieldRequired('mother_name') ? '*' : ''}
                                </label>
                                <input
                                    type="text"
                                    required={isFieldRequired('mother_name')}
                                    value={form.data.mother_name}
                                    onChange={(e) => form.setData('mother_name', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>
                        )}
                        {isFieldVisible('mother_phone') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('mother_phone', 'No. HP Ibu')}{' '}
                                    {isFieldRequired('mother_phone') ? '*' : ''}
                                </label>
                                <NumericInput
                                    required={isFieldRequired('mother_phone')}
                                    maxLength={15}
                                    value={form.data.mother_phone}
                                    onChange={(digits) => form.setData('mother_phone', digits)}
                                    placeholder="08xxxxxxxxxx"
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                                {form.errors.mother_phone && (
                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.mother_phone}</p>
                                )}
                            </div>
                        )}
                        {isFieldVisible('mother_job') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('mother_job', 'Pekerjaan Ibu')}{' '}
                                    {isFieldRequired('mother_job') ? '*' : ''}
                                </label>
                                <input
                                    type="text"
                                    required={isFieldRequired('mother_job')}
                                    value={form.data.mother_job}
                                    onChange={(e) => form.setData('mother_job', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>
                        )}
                        {isFieldVisible('guardian_name') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('guardian_name', 'Nama Wali')}{' '}
                                    {isFieldRequired('guardian_name') ? '*' : ''}
                                </label>
                                <input
                                    type="text"
                                    required={isFieldRequired('guardian_name')}
                                    value={form.data.guardian_name}
                                    onChange={(e) => form.setData('guardian_name', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>
                        )}
                        {isFieldVisible('guardian_phone') && (
                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    {fieldLabel('guardian_phone', 'No. HP Wali')}{' '}
                                    {isFieldRequired('guardian_phone') ? '*' : ''}
                                </label>
                                <NumericInput
                                    required={isFieldRequired('guardian_phone')}
                                    maxLength={15}
                                    value={form.data.guardian_phone}
                                    onChange={(digits) => form.setData('guardian_phone', digits)}
                                    placeholder="08xxxxxxxxxx"
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                                {form.errors.guardian_phone && (
                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.guardian_phone}</p>
                                )}
                            </div>
                        )}
                    </div>

                    {customBySection('orang_tua').length > 0 && (
                        <div className="mt-5 border-t border-[var(--border-default)] pt-4">
                            <DynamicCustomFields
                                fields={customBySection('orang_tua')}
                                values={form.data.custom_fields}
                                onChange={(k, v) =>
                                    form.setData('custom_fields', { ...form.data.custom_fields, [k]: v })
                                }
                            />
                        </div>
                    )}
                </AdmintyCard>

                {/* Optional Extra Custom Fields */}
                {anyExtraCustom && (
                    <AdmintyCard
                        title={formConfig?.section_tambahan_title || 'Data Tambahan Formulir'}
                        topBorder="primary"
                    >
                        <DynamicCustomFields
                            fields={customBySection('tambahan')}
                            values={form.data.custom_fields}
                            onChange={(k, v) => form.setData('custom_fields', { ...form.data.custom_fields, [k]: v })}
                        />
                        {form.errors.custom_fields && (
                            <p className="mt-2 mb-0 text-[12px] text-[#fe5d70]">{form.errors.custom_fields}</p>
                        )}
                    </AdmintyCard>
                )}

                {/* 4. Pengaturan Akun & Status Pendaftaran */}
                <AdmintyCard
                    title="4. Pengaturan Akun Portal & Status Awal"
                    subtitle="Kosongkan email bila siswa tidak memiliki email — akun portal dibuat otomatis oleh sistem"
                    topBorder="success"
                >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Email Pendaftar (Opsional)</label>
                            <input
                                type="email"
                                value={form.data.applicant_email}
                                onChange={(e) => form.setData('applicant_email', e.target.value)}
                                placeholder="Otomatis jika dikosongkan"
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                            {form.errors.applicant_email && (
                                <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">{form.errors.applicant_email}</p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Kata Sandi Awal (Opsional)</label>
                            <input
                                type="text"
                                value={form.data.initial_password}
                                onChange={(e) => form.setData('initial_password', e.target.value)}
                                placeholder="Otomatis acak (min. 8 karakter)"
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Status Awal Pendaftaran</label>
                            <CustomSelect
                                value={form.data.initial_status}
                                onChange={(val) => form.setData('initial_status', val)}
                                options={[
                                    { value: 'submitted', label: 'Terkirim — Masuk Antrean Verifikasi' },
                                    ...(canDirectVerify
                                        ? [{ value: 'verified', label: 'Langsung Terverifikasi Lengkap' }]
                                        : []),
                                    ...(allowDirectAccept
                                        ? [{ value: 'accepted', label: 'Langsung Diterima (Masuk Murid Diterima)' }]
                                        : []),
                                ]}
                            />
                        </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-default)] pt-4">
                        <ToggleRow
                            checked={form.data.send_whatsapp}
                            onChange={(val) => form.setData('send_whatsapp', val)}
                            variant="success"
                            label={
                                <span className="text-[13px] font-semibold">
                                    Kirim notifikasi WhatsApp konfirmasi pendaftaran (jika OpenWA aktif)
                                </span>
                            }
                            className="flex-1"
                        />

                        <button
                            type="submit"
                            disabled={form.processing}
                            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[2px] bg-[#0ac282] px-6 py-2.5 text-[13.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                        >
                            {form.processing ? <Save className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                            <span>
                                {form.processing ? 'Menyimpan Pendaftar...' : 'Simpan & Terbitkan Nomor Daftar'}
                            </span>
                        </button>
                    </div>
                </AdmintyCard>
            </form>
        </>
    );
}
