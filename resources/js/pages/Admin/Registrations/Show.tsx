import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    Award,
    Check,
    CheckCircle2,
    ClipboardCheck,
    Copy,
    Download,
    FileCheck2,
    FileText,
    KeyRound,
    Printer,
    Save,
    Trash2,
    Upload,
    Users,
    XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { ToggleRow } from '../../../components/ui/ToggleSwitch';
import { findSavedUrlForBasePath, useSyncedLastViewState } from '../../../hooks/useLastViewQuery';
import { usePermission } from '../../../hooks/usePermission';
import { useDateFormat } from '../../../lib/datetime';
import type { CustomFieldValues, FormFieldItem, SharedProps } from '../../../types/spmb';

interface RegistrationDetail {
    id: number;
    registration_number: string | null;
    status: string;
    full_name: string;
    nisn: string | null;
    nik: string | null;
    gender: string | null;
    birth_place: string | null;
    birth_date: string | null;
    religion: string | null;
    phone_wa: string | null;
    address_full: string | null;
    previous_school_name: string | null;
    previous_school_npsn: string | null;
    graduation_year: number | null;
    parents_json: {
        father_name: string | null;
        father_phone: string | null;
        father_job: string | null;
        mother_name: string | null;
        mother_phone: string | null;
        mother_job: string | null;
        guardian_name: string | null;
        guardian_phone: string | null;
    } | null;
    input_source?: string;
    custom_fields_json?: CustomFieldValues | null;
    revision_note: string | null;
    final_score: string | null;
}

interface ChoiceDetail {
    priority: number;
    major_id: number;
    major_code: string;
    major_name: string;
}

interface DocRequirement {
    id: number;
    code: string;
    label: string;
    is_required: boolean;
}

interface UploadedDoc {
    id: number;
    requirement_id: number;
    original_filename: string;
    mime_type: string;
    file_size_bytes: number;
    status: string;
    reviewer_note: string | null;
}

interface ScoringComponent {
    id: number;
    code: string;
    label: string;
    weight_percent: string;
    min_value: string;
    max_value: string;
    tie_breaker_priority: number;
}

interface ScoreRow {
    scoring_component_id: number;
    raw_value: string;
    weighted_value: string;
    notes: string | null;
}

interface SharedWaItem {
    id: number;
    registration_number: string | null;
    full_name: string;
    nisn: string | null;
    previous_school_name: string | null;
    status: string;
}

interface AvailableMajorQuotaOption {
    id: number;
    code: string;
    name: string;
    quota: number;
    accepted_count: number;
    is_applicant_choice: boolean;
}

interface ReregistrationBrief {
    id: number;
    accepted_major_id: number | null;
    status: string;
    admin_note: string | null;
}

interface ShowProps {
    registration: RegistrationDetail;
    wave: { id: number; name: string };
    track: { id: number; name: string };
    majorChoices: ChoiceDetail[];
    requirements: DocRequirement[];
    uploadedDocuments: UploadedDoc[];
    scoringComponents: ScoringComponent[];
    scores: ScoreRow[];
    requiresPayment: boolean;
    invoice: { invoice_number: string; amount: string; status: string } | null;
    reregistration?: ReregistrationBrief | null;
    availableMajors?: AvailableMajorQuotaOption[];
    formFields?: FormFieldItem[];
    sharedWaRegistrations?: SharedWaItem[];
}

interface ResetPasswordFlashInfo {
    student_name: string;
    phone: string | null;
    nisn: string | null;
    password: string;
    wa_sent: boolean;
}

export default function RegistrationShow({
    registration,
    wave,
    track,
    majorChoices,
    requirements,
    uploadedDocuments,
    scoringComponents,
    scores,
    requiresPayment,
    invoice,
    reregistration = null,
    availableMajors = [],
    formFields = [],
    sharedWaRegistrations = [],
}: ShowProps) {
    const page = usePage<SharedProps>();
    const { can } = usePermission();
    const confirm = useConfirm();
    const { formatDateLong } = useDateFormat();
    const syncedLastView = useSyncedLastViewState(
        page.props.lastViewUrl,
        page.props.lastWorkingView,
        page.props.recentViews,
    );
    const backToRegistrationsHref =
        findSavedUrlForBasePath(syncedLastView.recentViews, '/admin/registrations') ?? '/admin/registrations';
    const [uploadingReqId, setUploadingReqId] = useState<number | null>(null);
    const [copiedResetPwd, setCopiedResetPwd] = useState(false);
    const [acceptModalOpen, setAcceptModalOpen] = useState(false);

    const admissionCfg = page.props.school.admission_config;
    const selectionEnabled = admissionCfg?.selection_module_enabled ?? false;
    const reregistrationEnabled = admissionCfg?.reregistration_module_enabled ?? true;
    const majorSelectionEnabled = admissionCfg?.major_selection_enabled ?? true;
    const strictQuotaEnforcement = admissionCfg?.strict_quota_enforcement ?? false;
    const allowAcceptFromDraft = admissionCfg?.allow_accept_from_draft ?? true;
    const canAccept = can('registrations.verify') || can('selection.finalize');

    const isAccepted = registration.status === 'accepted' || registration.status === 'reregistered';
    const acceptedMajorObj = useMemo(() => {
        if (!reregistration?.accepted_major_id) return null;
        return (
            availableMajors.find((m) => m.id === reregistration.accepted_major_id) ??
            majorChoices.find((c) => c.major_id === reregistration.accepted_major_id) ??
            null
        );
    }, [reregistration, availableMajors, majorChoices]);

    const defaultAcceptMajorId = useMemo(() => {
        if (reregistration?.accepted_major_id) return String(reregistration.accepted_major_id);
        if (majorChoices[0]?.major_id) return String(majorChoices[0].major_id);
        if (availableMajors[0]?.id) return String(availableMajors[0].id);
        return '';
    }, [reregistration, majorChoices, availableMajors]);

    const acceptForm = useForm({
        accepted_major_id: defaultAcceptMajorId,
        admin_note: reregistration?.admin_note ?? '',
        allow_over_quota: false,
    });

    function openAcceptModal() {
        acceptForm.setData({
            accepted_major_id: defaultAcceptMajorId,
            admin_note: reregistration?.admin_note ?? '',
            allow_over_quota: false,
        });
        acceptForm.clearErrors();
        setAcceptModalOpen(true);
    }

    function submitDirectAccept(e: FormEvent) {
        e.preventDefault();
        acceptForm.transform((data) => ({
            accepted_major_id: data.accepted_major_id ? Number(data.accepted_major_id) : null,
            admin_note: data.admin_note || null,
            allow_over_quota: data.allow_over_quota,
        }));
        acceptForm.post(`/admin/registrations/${registration.id}/accept`, {
            preserveScroll: true,
            onSuccess: () => setAcceptModalOpen(false),
        });
    }

    const acceptMajorOptions = useMemo(() => {
        const sorted = [...availableMajors].sort(
            (a, b) => Number(b.is_applicant_choice) - Number(a.is_applicant_choice),
        );
        return sorted.map((m) => {
            const quotaInfo = m.quota > 0 ? `Terisi ${m.accepted_count}/${m.quota}` : `Diterima: ${m.accepted_count}`;
            return {
                value: String(m.id),
                label: `${m.code} — ${m.name}`,
                description: m.is_applicant_choice ? `Pilihan pendaftar · ${quotaInfo}` : quotaInfo,
            };
        });
    }, [availableMajors]);

    const flashObj = (page as unknown as { flash?: Record<string, unknown> }).flash;
    const resetPasswordInfo =
        flashObj && typeof flashObj.reset_password_info === 'object' && flashObj.reset_password_info !== null
            ? (flashObj.reset_password_info as ResetPasswordFlashInfo)
            : null;

    const resetPasswordForm = useForm({
        new_password: '',
        send_whatsapp: true,
    });

    async function handleResetApplicantPassword(e: FormEvent) {
        e.preventDefault();
        const ok = await confirm({
            title: 'Reset Kata Sandi Peserta',
            message: `Buat kata sandi baru untuk akun portal "${registration.full_name}"? Kata sandi lama peserta tidak lagi berlaku.`,
            confirmLabel: 'Ya, Reset Sandi',
            variant: 'warning',
        });
        if (!ok) return;
        resetPasswordForm.post(`/admin/registrations/${registration.id}/reset-password`, {
            preserveScroll: true,
            onSuccess: () => {
                resetPasswordForm.setData('new_password', '');
                setCopiedResetPwd(false);
            },
        });
    }

    function copyResetPassword(pwd: string) {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(pwd);
            setCopiedResetPwd(true);
            window.setTimeout(() => setCopiedResetPwd(false), 2200);
        }
    }

    function handleAdminUploadDoc(reqId: number, event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) return;
        setUploadingReqId(reqId);
        router.post(
            `/admin/registrations/${registration.id}/documents/${reqId}`,
            { file },
            {
                forceFormData: true,
                preserveScroll: true,
                onFinish: () => {
                    setUploadingReqId(null);
                    event.target.value = '';
                },
            },
        );
    }

    const customFieldDefs = useMemo(() => formFields.filter((f) => !f.is_system), [formFields]);
    const customValues = registration.custom_fields_json ?? {};

    const uploadedByReq = useMemo(() => {
        const map = new Map<number, UploadedDoc>();
        for (const doc of uploadedDocuments) {
            map.set(doc.requirement_id, doc);
        }
        return map;
    }, [uploadedDocuments]);

    const [docNotes, setDocNotes] = useState<Record<number, string>>(() => {
        const initial: Record<number, string> = {};
        for (const doc of uploadedDocuments) {
            initial[doc.id] = doc.reviewer_note ?? '';
        }
        return initial;
    });

    function handleVerifyDocument(docId: number, status: 'approved' | 'revision_required' | 'rejected') {
        router.put(
            `/admin/registration-documents/${docId}/verify`,
            {
                status,
                reviewer_note: docNotes[docId] || null,
            },
            { preserveScroll: true },
        );
    }

    const statusForm = useForm({
        status: registration.status === 'submitted' ? 'verified' : registration.status,
        revision_note: registration.revision_note ?? '',
    });

    function submitOverallStatus(e: FormEvent) {
        e.preventDefault();
        statusForm.put(`/admin/registrations/${registration.id}/status`, { preserveScroll: true });
    }

    const scoreMap = useMemo(() => {
        const map = new Map<number, ScoreRow>();
        for (const s of scores) {
            map.set(s.scoring_component_id, s);
        }
        return map;
    }, [scores]);

    const [scoreDrafts, setScoreDrafts] = useState<Record<number, { raw_value: string; notes: string }>>(() => {
        const initial: Record<number, { raw_value: string; notes: string }> = {};
        for (const comp of scoringComponents) {
            const existing = scoreMap.get(comp.id);
            initial[comp.id] = {
                raw_value: existing ? String(existing.raw_value) : '0',
                notes: existing?.notes ?? '',
            };
        }
        return initial;
    });

    const [savingScores, setSavingScores] = useState(false);

    const liveTotalScore = useMemo(() => {
        return scoringComponents.reduce((sum, comp) => {
            const raw = Number(scoreDrafts[comp.id]?.raw_value ?? 0);
            const weight = Number(comp.weight_percent ?? 0);
            if (Number.isNaN(raw) || Number.isNaN(weight)) return sum;
            return sum + raw * (weight / 100);
        }, 0);
    }, [scoringComponents, scoreDrafts]);

    function submitScores(e: FormEvent) {
        e.preventDefault();
        setSavingScores(true);
        router.put(
            `/admin/registrations/${registration.id}/scores`,
            {
                entries: scoringComponents.map((comp) => ({
                    scoring_component_id: comp.id,
                    raw_value: scoreDrafts[comp.id]?.raw_value || '0',
                    notes: scoreDrafts[comp.id]?.notes || null,
                })),
            },
            {
                preserveScroll: true,
                onFinish: () => setSavingScores(false),
            },
        );
    }

    return (
        <>
            <Head title={`Verifikasi — ${registration.full_name}`} />
            <PageHeader
                title={registration.full_name}
                description={`${registration.registration_number || `#${registration.id}`} · ${wave.name} · ${track.name}${registration.input_source === 'admin_manual' ? ' · Input Manual Panitia' : ''}`}
                icon={<ClipboardCheck className="h-6 w-6" />}
                iconBgClass="bg-[#01a9ac]"
                breadcrumbs={[
                    { label: 'Verifikasi Pendaftar', href: backToRegistrationsHref },
                    { label: registration.registration_number || `#${registration.id}` },
                ]}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <a
                            href={`/admin/registrations/${registration.id}/form-print`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#01a9ac] bg-[var(--surface-card)] px-3 py-2 text-[12px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                        >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Cetak Formulir</span>
                        </a>
                        <a
                            href={`/admin/registrations/${registration.id}/form.pdf?download=1`}
                            className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#404E67] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-90"
                        >
                            <FileText className="h-3.5 w-3.5" />
                            <span>Formulir PDF</span>
                        </a>
                        <a
                            href={`/admin/registrations/${registration.id}/card.pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            <Download className="h-3.5 w-3.5" />
                            <span>Kartu PDF</span>
                        </a>
                        {(registration.status === 'accepted' || registration.status === 'reregistered') && (
                            <a
                                href={`/admin/registrations/${registration.id}/skl.pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-90"
                            >
                                <Download className="h-3.5 w-3.5" />
                                <span>Surat Lulus PDF</span>
                            </a>
                        )}
                        {registration.status === 'draft' && can('registrations.verify') && (
                            <button
                                type="button"
                                onClick={async () => {
                                    const ok = await confirm({
                                        title: 'Hapus Draft Pendaftaran',
                                        message: `Hapus draft pendaftaran "${registration.full_name}" dari sistem? Tindakan ini tidak dapat dibatalkan.`,
                                        confirmLabel: 'Ya, Hapus Draft',
                                        variant: 'danger',
                                    });
                                    if (!ok) return;
                                    router.delete(`/admin/registrations/${registration.id}/draft`);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border border-[#fe5d70] px-3 py-2 text-[12px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus Draft</span>
                            </button>
                        )}
                        <Link
                            href={backToRegistrationsHref}
                            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-2 text-[13px] font-semibold hover:border-[#01a9ac] hover:text-[#01a9ac]"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            <span>Kembali</span>
                        </Link>
                    </div>
                }
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Left 2 Columns: Biodata & Berkas */}
                <div className="space-y-6 lg:col-span-2">
                    {sharedWaRegistrations.length > 0 && (
                        <AdmintyCard
                            title={`Pendaftar Lain dengan Nomor WA Sama (${sharedWaRegistrations.length})`}
                            subtitle={`Nomor WhatsApp ${registration.phone_wa ?? ''} juga dipakai oleh pendaftar berikut (saudara kandung / kolektif / draft ulang)`}
                            topBorder="warning"
                        >
                            <ul className="m-0 list-none space-y-2 p-0">
                                {sharedWaRegistrations.map((item) => (
                                    <li
                                        key={item.id}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3.5 py-2.5 text-[12.5px]"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text-heading)]">
                                                <Users className="h-3.5 w-3.5 shrink-0 text-[#01a9ac]" />
                                                <span>{item.full_name}</span>
                                                <span className="rounded bg-[#404E67]/12 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                                                    {item.status === 'draft' ? 'Draft' : item.status}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-[var(--text-muted)]">
                                                {item.registration_number || `#${item.id}`} · NISN: {item.nisn || '—'} ·{' '}
                                                {item.previous_school_name || '—'}
                                            </div>
                                        </div>
                                        <Link
                                            href={`/admin/registrations/${item.id}`}
                                            className="inline-flex shrink-0 items-center rounded-[2px] border border-[#01a9ac] px-2.5 py-1 text-[11.5px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                        >
                                            Buka Detail
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </AdmintyCard>
                    )}

                    <AdmintyCard title="Biodata Siswa & Pilihan Jurusan" topBorder="primary">
                        <dl className="m-0 grid grid-cols-1 gap-4 text-[13px] sm:grid-cols-2">
                            <div>
                                <dt className="text-[11px] text-[var(--text-muted)] uppercase">NISN / NIK</dt>
                                <dd className="m-0 font-semibold">
                                    {registration.nisn || '—'} / {registration.nik || '—'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-[11px] text-[var(--text-muted)] uppercase">WhatsApp Aktif</dt>
                                <dd className="m-0 font-semibold text-[#01a9ac]">{registration.phone_wa || '—'}</dd>
                            </div>
                            <div>
                                <dt className="text-[11px] text-[var(--text-muted)] uppercase">TTL & Gender</dt>
                                <dd className="m-0 font-semibold">
                                    {registration.birth_place || '—'}, {formatDateLong(registration.birth_date)} (
                                    {registration.gender === 'P' ? 'Perempuan' : 'Laki-laki'})
                                </dd>
                            </div>
                            <div>
                                <dt className="text-[11px] text-[var(--text-muted)] uppercase">Asal Sekolah</dt>
                                <dd className="m-0 font-semibold">
                                    {registration.previous_school_name || '—'}{' '}
                                    {registration.graduation_year ? `(${registration.graduation_year})` : ''}
                                </dd>
                            </div>
                            <div className="sm:col-span-2">
                                <dt className="text-[11px] text-[var(--text-muted)] uppercase">Alamat Lengkap</dt>
                                <dd className="m-0 font-medium">{registration.address_full || '—'}</dd>
                            </div>
                            <div className="sm:col-span-2">
                                <dt className="mb-1 text-[11px] text-[var(--text-muted)] uppercase">Pilihan Jurusan</dt>
                                <dd className="m-0 flex flex-wrap gap-2">
                                    {majorChoices.map((c) => (
                                        <span
                                            key={c.major_id}
                                            className="rounded-[4px] bg-[#404E67] px-3 py-1 text-[12px] font-semibold text-white"
                                        >
                                            Pilihan #{c.priority}: {c.major_code} — {c.major_name}
                                        </span>
                                    ))}
                                </dd>
                            </div>
                            {registration.parents_json && (
                                <div className="border-t border-[var(--border-default)] pt-3 sm:col-span-2">
                                    <dt className="mb-1 text-[11px] text-[var(--text-muted)] uppercase">
                                        Orang Tua / Wali
                                    </dt>
                                    <dd className="m-0 grid grid-cols-1 gap-2 text-[12px] sm:grid-cols-2">
                                        <div>
                                            Ayah: <strong>{registration.parents_json.father_name || '—'}</strong> (
                                            {registration.parents_json.father_phone || '—'})
                                        </div>
                                        <div>
                                            Ibu: <strong>{registration.parents_json.mother_name || '—'}</strong> (
                                            {registration.parents_json.mother_phone || '—'})
                                        </div>
                                    </dd>
                                </div>
                            )}
                            {customFieldDefs.length > 0 && (
                                <div className="border-t border-[var(--border-default)] pt-3 sm:col-span-2">
                                    <dt className="mb-2 text-[11px] text-[var(--text-muted)] uppercase">
                                        Data Tambahan Formulir
                                    </dt>
                                    <dd className="m-0 grid grid-cols-1 gap-2.5 text-[12.5px] sm:grid-cols-2">
                                        {customFieldDefs.map((field) => {
                                            const raw = customValues[field.field_key];
                                            let display = '—';
                                            if (field.field_type === 'checkbox') {
                                                display = raw ? 'Ya' : 'Tidak';
                                            } else if (field.field_type === 'date' && typeof raw === 'string' && raw) {
                                                display = formatDateLong(raw);
                                            } else if (
                                                (field.field_type === 'select' || field.field_type === 'radio') &&
                                                typeof raw === 'string' &&
                                                raw
                                            ) {
                                                const opt = field.options_json?.find((o) => o.value === raw);
                                                display = opt ? opt.label : raw;
                                            } else if (
                                                (typeof raw === 'string' || typeof raw === 'number') &&
                                                String(raw).trim() !== ''
                                            ) {
                                                display = String(raw);
                                            }
                                            return (
                                                <div key={field.id}>
                                                    <span className="text-[var(--text-muted)]">{field.label}: </span>
                                                    <strong className="text-[var(--text-heading)]">{display}</strong>
                                                </div>
                                            );
                                        })}
                                    </dd>
                                </div>
                            )}
                        </dl>
                    </AdmintyCard>

                    <AdmintyCard
                        title="Pemeriksaan Berkas Persyaratan"
                        subtitle="Unduh atau tinjau file privat lalu setujui / minta revisi berkas"
                        topBorder="warning"
                    >
                        <div className="space-y-4">
                            {requirements.map((req) => {
                                const doc = uploadedByReq.get(req.id);
                                return (
                                    <div
                                        key={req.id}
                                        className="rounded-[4px] border border-[var(--border-default)] p-4"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <FileCheck2 className="h-4 w-4 text-[#01a9ac]" />
                                                <span className="text-[14px] font-semibold">{req.label}</span>
                                                <span
                                                    className={`rounded-[4px] px-2 py-0.5 text-[10px] font-semibold text-white ${
                                                        req.is_required ? 'bg-[#fe5d70]' : 'bg-[#919aa3]'
                                                    }`}
                                                >
                                                    {req.is_required ? 'Wajib' : 'Opsional'}
                                                </span>
                                            </div>
                                            {doc ? (
                                                <span
                                                    className={`rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold text-white ${
                                                        doc.status === 'approved'
                                                            ? 'bg-[#0ac282]'
                                                            : doc.status === 'revision_required' ||
                                                                doc.status === 'rejected'
                                                              ? 'bg-[#fe5d70]'
                                                              : 'bg-[#fe9365]'
                                                    }`}
                                                >
                                                    {doc.status}
                                                </span>
                                            ) : (
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[12px] text-[var(--text-muted)]">
                                                        Belum diunggah
                                                    </span>
                                                    {can('registrations.create') && (
                                                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-[#01a9ac] px-2.5 py-1 text-[11.5px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white">
                                                            <Upload className="h-3.5 w-3.5" />
                                                            <span>
                                                                {uploadingReqId === req.id
                                                                    ? 'Mengunggah...'
                                                                    : 'Unggah (Panitia)'}
                                                            </span>
                                                            <input
                                                                type="file"
                                                                className="hidden"
                                                                disabled={uploadingReqId === req.id}
                                                                onChange={(e) => handleAdminUploadDoc(req.id, e)}
                                                            />
                                                        </label>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {doc && (
                                            <div className="mt-3 space-y-3">
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                                                    <span className="text-[var(--text-muted)]">
                                                        {doc.original_filename} (
                                                        {(doc.file_size_bytes / 1024).toFixed(0)} KB)
                                                    </span>
                                                    <a
                                                        href={`/admin/documents/${doc.id}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#01a9ac] px-3 py-1 text-[12px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                                    >
                                                        <Download className="h-3.5 w-3.5" />
                                                        <span>Unduh / Lihat Berkas</span>
                                                    </a>
                                                </div>

                                                {can('registrations.verify') && (
                                                    <div className="flex flex-col gap-2 border-t border-[var(--border-default)] pt-3 sm:flex-row">
                                                        <input
                                                            type="text"
                                                            value={docNotes[doc.id] ?? ''}
                                                            onChange={(e) =>
                                                                setDocNotes((prev) => ({
                                                                    ...prev,
                                                                    [doc.id]: e.target.value,
                                                                }))
                                                            }
                                                            placeholder="Catatan verifikator (wajib jika revisi/tolak)..."
                                                            className="flex-1 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12px] outline-none focus:border-[#01a9ac]"
                                                        />
                                                        <div className="flex shrink-0 gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleVerifyDocument(doc.id, 'approved')}
                                                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#0ac282] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                                <span>Setujui</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleVerifyDocument(doc.id, 'revision_required')
                                                                }
                                                                className="cursor-pointer rounded-[2px] bg-[#fe9365] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                                                            >
                                                                Revisi
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleVerifyDocument(doc.id, 'rejected')}
                                                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#fe5d70] px-2.5 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                                                            >
                                                                <XCircle className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </AdmintyCard>
                </div>

                {/* Right Column: Decision & Scoring */}
                <div className="space-y-6">
                    {requiresPayment && (
                        <AdmintyCard title="Status Pembayaran" topBorder="info">
                            {invoice ? (
                                <div className="space-y-1 text-[13px]">
                                    <div className="font-mono font-bold text-[#01a9ac]">{invoice.invoice_number}</div>
                                    <div>Nominal: Rp {Number(invoice.amount).toLocaleString('id-ID')}</div>
                                    <div>
                                        Status: <strong className="uppercase">{invoice.status}</strong>
                                    </div>
                                </div>
                            ) : (
                                <p className="m-0 text-[12px] text-[var(--text-muted)]">Tagihan belum diterbitkan.</p>
                            )}
                        </AdmintyCard>
                    )}

                    {(isAccepted || (canAccept && (registration.status !== 'draft' || allowAcceptFromDraft))) && (
                        <AdmintyCard
                            title="Status Penerimaan"
                            subtitle="Tetapkan calon murid diterima atau cetak Surat Keterangan Diterima"
                            topBorder="success"
                        >
                            {isAccepted ? (
                                <div className="space-y-3">
                                    <div className="rounded-[4px] border border-[#0ac282]/40 bg-[#0ac282]/10 p-3.5">
                                        <div className="flex items-center gap-2 text-[13px] font-bold text-[#0ac282]">
                                            <Award className="h-4 w-4 shrink-0" />
                                            <span>
                                                {registration.status === 'reregistered' && reregistrationEnabled
                                                    ? 'DITERIMA & DAFTAR ULANG SAH'
                                                    : 'DITERIMA'}
                                            </span>
                                        </div>
                                        {acceptedMajorObj && (
                                            <p className="mt-1.5 mb-0 text-[12.5px] text-[var(--text-primary)]">
                                                Jurusan:{' '}
                                                <strong>
                                                    {'code' in acceptedMajorObj
                                                        ? `${acceptedMajorObj.code} — ${acceptedMajorObj.name}`
                                                        : `${acceptedMajorObj.major_code} — ${acceptedMajorObj.major_name}`}
                                                </strong>
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        <a
                                            href={`/admin/registrations/${registration.id}/skl.pdf`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 py-2 text-[12.5px] font-semibold text-white hover:opacity-90"
                                        >
                                            <Download className="h-3.5 w-3.5" />
                                            <span>Cetak SKL</span>
                                        </a>
                                        <Link
                                            href="/admin/accepted"
                                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3 py-2 text-[12.5px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                        >
                                            <Award className="h-3.5 w-3.5 text-[#01a9ac]" />
                                            <span>Murid Diterima</span>
                                        </Link>
                                    </div>

                                    {canAccept && majorSelectionEnabled && availableMajors.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={openAcceptModal}
                                            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-[12px] font-semibold text-[var(--text-muted)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                        >
                                            <span>Ubah Jurusan Diterima / Catatan</span>
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-muted)]">
                                        {selectionEnabled ? (
                                            <>
                                                Tetapkan calon murid ini <strong>Diterima</strong> secara langsung, atau
                                                proses melalui{' '}
                                                <Link
                                                    href="/admin/selection"
                                                    className="font-semibold text-[#01a9ac] hover:underline"
                                                >
                                                    Seleksi & Perangkingan
                                                </Link>
                                                .
                                            </>
                                        ) : (
                                            <>
                                                Tetapkan calon murid ini langsung sebagai <strong>Diterima</strong> agar
                                                masuk ke direktori Murid Diterima dan dapat mencetak SKL.
                                            </>
                                        )}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={openAcceptModal}
                                        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#0ac282] px-4 py-2.5 text-[13px] font-semibold text-white hover:opacity-90"
                                    >
                                        <Award className="h-4 w-4" />
                                        <span>Tetapkan Diterima</span>
                                    </button>
                                </div>
                            )}
                        </AdmintyCard>
                    )}

                    {can('registrations.verify') && (
                        <AdmintyCard title="Ubah Status Pendaftar" topBorder="primary">
                            <form onSubmit={submitOverallStatus} noValidate className="space-y-3.5">
                                <div>
                                    <label className="mb-1 block text-[12px] font-semibold">
                                        Status Saat Ini:{' '}
                                        <span className="text-[#01a9ac] uppercase">{registration.status}</span>
                                    </label>
                                    <CustomSelect
                                        value={statusForm.data.status}
                                        onChange={(val) => statusForm.setData('status', val)}
                                        options={[
                                            { value: 'accepted', label: 'Diterima' },
                                            {
                                                value: 'verified',
                                                label: selectionEnabled
                                                    ? 'Terverifikasi Lengkap (Siap Seleksi)'
                                                    : 'Terverifikasi Lengkap',
                                            },
                                            { value: 'under_review', label: 'Sedang Diperiksa' },
                                            { value: 'submitted', label: 'Terkirim (Antre)' },
                                            { value: 'revision_required', label: 'Minta Revisi ke Pendaftar' },
                                            { value: 'rejected', label: 'Tolak Pendaftaran' },
                                        ]}
                                    />
                                    {statusForm.errors.status && (
                                        <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                            {statusForm.errors.status}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12px] font-semibold">
                                        Catatan Panitia / Revisi
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={statusForm.data.revision_note}
                                        onChange={(e) => statusForm.setData('revision_note', e.target.value)}
                                        placeholder="Wajib diisi jika memilih Minta Revisi atau Tolak..."
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                    {statusForm.errors.revision_note && (
                                        <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                            {statusForm.errors.revision_note}
                                        </p>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={statusForm.processing}
                                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#01a9ac] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                                >
                                    <CheckCircle2 className="h-4 w-4" />
                                    <span>{statusForm.processing ? 'Menyimpan...' : 'Simpan Perubahan Status'}</span>
                                </button>
                            </form>
                        </AdmintyCard>
                    )}

                    {selectionEnabled && can('scores.manage') && (
                        <AdmintyCard
                            title="Input Nilai Seleksi"
                            subtitle={`Komponen bobot jalur ${track.name}`}
                            topBorder="primary"
                        >
                            <form onSubmit={submitScores} noValidate className="space-y-4">
                                {scoringComponents.map((comp) => (
                                    <div
                                        key={comp.id}
                                        className="rounded-[4px] border border-[var(--border-default)] p-3"
                                    >
                                        <div className="mb-1.5 flex items-center justify-between text-[12px]">
                                            <span className="font-semibold">{comp.label}</span>
                                            <span className="rounded bg-[#01a9ac]/15 px-2 py-0.5 font-bold text-[#01a9ac]">
                                                Bobot {comp.weight_percent}%
                                            </span>
                                        </div>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min={comp.min_value}
                                            max={comp.max_value}
                                            value={scoreDrafts[comp.id]?.raw_value ?? '0'}
                                            onChange={(e) =>
                                                setScoreDrafts((prev) => ({
                                                    ...prev,
                                                    [comp.id]: {
                                                        ...(prev[comp.id] ?? { notes: '' }),
                                                        raw_value: e.target.value,
                                                    },
                                                }))
                                            }
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px] font-semibold outline-none focus:border-[#01a9ac]"
                                        />
                                        <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                                            Rentang: {comp.min_value} – {comp.max_value} · Prioritas tie-breaker #
                                            {comp.tie_breaker_priority}
                                        </div>
                                    </div>
                                ))}

                                <div className="flex items-center justify-between rounded-[4px] bg-[#404E67] px-4 py-3 text-white">
                                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
                                        <Award className="h-4 w-4 text-[#fe9365]" />
                                        <span>Estimasi Skor Akhir</span>
                                    </span>
                                    <span className="font-mono text-[18px] font-bold">{liveTotalScore.toFixed(2)}</span>
                                </div>

                                <button
                                    type="submit"
                                    disabled={savingScores}
                                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#01a9ac] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                                >
                                    <Save className="h-4 w-4" />
                                    <span>{savingScores ? 'Menghitung & Menyimpan...' : 'Simpan Nilai Seleksi'}</span>
                                </button>
                            </form>
                        </AdmintyCard>
                    )}

                    {can('registrations.verify') && (
                        <AdmintyCard
                            title="Reset Sandi Akun Peserta"
                            subtitle="Bantu peserta yang lupa sandi agar bisa masuk kembali ke portal"
                            topBorder="warning"
                        >
                            {resetPasswordInfo && (
                                <div className="mb-4 rounded-[4px] border border-[#0ac282]/50 bg-[#0ac282]/10 p-3.5 text-[12.5px]">
                                    <div className="mb-1.5 flex items-center justify-between gap-2 font-bold text-[#0ac282]">
                                        <span>Kata Sandi Baru Siap Diberikan</span>
                                        <button
                                            type="button"
                                            onClick={() => copyResetPassword(resetPasswordInfo.password)}
                                            className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#0ac282] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                                        >
                                            {copiedResetPwd ? (
                                                <>
                                                    <Check className="h-3 w-3" />
                                                    <span>Tersalin</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Copy className="h-3 w-3" />
                                                    <span>Salin</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                    <div className="rounded-[3px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 font-mono text-[15px] font-bold tracking-wider text-[var(--text-heading)]">
                                        {resetPasswordInfo.password}
                                    </div>
                                    <div className="mt-2 space-y-0.5 text-[11.5px] text-[var(--text-muted)]">
                                        {resetPasswordInfo.phone && (
                                            <div>
                                                Login WA: <strong>{resetPasswordInfo.phone}</strong>
                                            </div>
                                        )}
                                        {resetPasswordInfo.nisn && (
                                            <div>
                                                Login NISN: <strong>{resetPasswordInfo.nisn}</strong>
                                            </div>
                                        )}
                                        <div>
                                            {resetPasswordInfo.wa_sent
                                                ? 'Pesan WhatsApp otomatis telah dimasukkan ke antrean OpenWA.'
                                                : 'Sampaikan sandi sementara ini langsung kepada peserta atau orang tua.'}
                                        </div>
                                    </div>
                                </div>
                            )}

                            <form
                                onSubmit={(e) => void handleResetApplicantPassword(e)}
                                noValidate
                                className="space-y-3.5"
                            >
                                <div>
                                    <label className="mb-1 block text-[12px] font-semibold">
                                        Kata Sandi Baru (Opsional)
                                    </label>
                                    <input
                                        type="text"
                                        value={resetPasswordForm.data.new_password}
                                        onChange={(e) => resetPasswordForm.setData('new_password', e.target.value)}
                                        placeholder="Kosongkan untuk sandi acak otomatis (min. 8 karakter)"
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                    />
                                    {resetPasswordForm.errors.new_password && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">
                                            {resetPasswordForm.errors.new_password}
                                        </p>
                                    )}
                                </div>

                                <ToggleRow
                                    size="sm"
                                    checked={resetPasswordForm.data.send_whatsapp}
                                    onChange={(val) => resetPasswordForm.setData('send_whatsapp', val)}
                                    label={
                                        <span className="text-[12px] text-[var(--text-primary)]">
                                            Kirim sandi baru ke WhatsApp peserta (jika OpenWA aktif)
                                        </span>
                                    }
                                />

                                <button
                                    type="submit"
                                    disabled={resetPasswordForm.processing}
                                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#fe9365] px-4 py-2.5 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                                >
                                    <KeyRound className="h-4 w-4" />
                                    <span>
                                        {resetPasswordForm.processing
                                            ? 'Mengatur Ulang Sandi...'
                                            : 'Reset Sandi Akun Peserta'}
                                    </span>
                                </button>
                            </form>
                        </AdmintyCard>
                    )}
                </div>
            </div>

            <AppModal
                open={acceptModalOpen}
                onClose={() => setAcceptModalOpen(false)}
                title={isAccepted ? 'Perbarui Penetapan Penerimaan' : 'Tetapkan Calon Murid Diterima'}
                subtitle={`${registration.full_name} · ${registration.registration_number ?? `#${registration.id}`}`}
                headerIcon={<Award className="h-5 w-5 text-[#0ac282]" />}
                size="md"
            >
                <form onSubmit={submitDirectAccept} noValidate className="space-y-4">
                    {majorSelectionEnabled && availableMajors.length > 0 && (
                        <div>
                            <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]">
                                Jurusan / Peminatan Diterima
                            </label>
                            <CustomSelect
                                value={acceptForm.data.accepted_major_id}
                                onChange={(val) => acceptForm.setData('accepted_major_id', val)}
                                options={acceptMajorOptions}
                                placeholder="Pilih jurusan tujuan..."
                                ariaLabel="Jurusan diterima"
                            />
                            {acceptForm.errors.accepted_major_id && (
                                <p className="mt-1.5 mb-0 text-[12px] text-[#fe5d70]">
                                    {acceptForm.errors.accepted_major_id}
                                </p>
                            )}
                        </div>
                    )}

                    <div>
                        <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-heading)]">
                            Catatan Panitia (Opsional)
                        </label>
                        <textarea
                            rows={2}
                            maxLength={500}
                            value={acceptForm.data.admin_note}
                            onChange={(e) => acceptForm.setData('admin_note', e.target.value)}
                            placeholder="Contoh: Diterima gelombang 1 / berkas lengkap..."
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[12.5px] outline-none focus:border-[#01a9ac]"
                        />
                    </div>

                    {strictQuotaEnforcement && (
                        <ToggleRow
                            size="sm"
                            checked={acceptForm.data.allow_over_quota}
                            onChange={(val) => acceptForm.setData('allow_over_quota', val)}
                            label={
                                <span className="text-[12px] text-[var(--text-primary)]">
                                    Izinkan melampaui kuota jurusan (khusus bila kursi tambahan disetujui panitia)
                                </span>
                            }
                        />
                    )}

                    <div className="rounded-[4px] border border-[#0ac282]/30 bg-[#0ac282]/10 p-3 text-[12px] leading-relaxed text-[var(--text-primary)]">
                        Peserta akan langsung tercatat di menu <strong>Murid Diterima</strong>
                        {reregistrationEnabled ? (
                            <>
                                {' '}
                                dan <strong>Daftar Ulang</strong>
                            </>
                        ) : null}
                        , dapat mengunduh Surat Keterangan Lulus (SKL), serta menerima pemberitahuan di portal &
                        WhatsApp (jika aktif).
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-default)] pt-3">
                        <button
                            type="button"
                            onClick={() => setAcceptModalOpen(false)}
                            className="cursor-pointer rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={acceptForm.processing}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                        >
                            <Award className="h-4 w-4" />
                            <span>
                                {acceptForm.processing
                                    ? 'Menyimpan...'
                                    : isAccepted
                                      ? 'Simpan Perubahan'
                                      : 'Konfirmasi Diterima'}
                            </span>
                        </button>
                    </div>
                </form>
            </AppModal>
        </>
    );
}
