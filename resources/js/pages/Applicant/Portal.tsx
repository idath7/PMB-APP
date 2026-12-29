import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    CreditCard,
    Download,
    FileCheck2,
    FileText,
    GraduationCap,
    Home,
    Info,
    LogOut,
    Moon,
    Printer,
    QrCode,
    Send,
    Sun,
    Upload,
    User as UserIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { DynamicCustomFields } from '../../components/spmb/DynamicCustomFields';
import { WhatsAppIcon, buildWhatsAppUrl } from '../../components/ui/BrandIcons';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { DateInput } from '../../components/ui/DateInput';
import { NotificationBellDropdown } from '../../components/ui/NotificationBellDropdown';
import { NumericInput } from '../../components/ui/NumericInput';
import { readUrlIntParam, useLastViewQuerySync } from '../../hooks/useLastViewQuery';
import { clearScrollMemory, useScrollMemory } from '../../hooks/useScrollMemory';
import { useTheme } from '../../hooks/useTheme';
import { useDateFormat } from '../../lib/datetime';
import type {
    AdmissionWorkflowConfig,
    CustomFieldValues,
    FormConfigData,
    FormFieldItem,
    PortalDuplicateHelpFlash,
    SharedProps,
} from '../../types/spmb';

interface SchoolDetail {
    school_name: string;
    school_level: string;
    npsn: string | null;
    phone: string | null;
    email: string | null;
    payment_module_enabled: boolean;
    admission_config?: AdmissionWorkflowConfig;
}

interface AcademicYearInfo {
    id: number;
    name: string;
}

interface WaveInfo {
    id: number;
    code: string;
    name: string;
    registration_start_date: string;
    registration_end_date: string;
    is_paid_registration: boolean;
    registration_fee: string;
    status: string;
}

interface MajorInfo {
    id: number;
    code: string;
    name: string;
    total_quota: number;
}

interface DocRequirement {
    id: number;
    code: string;
    label: string;
    description: string | null;
    is_required: boolean;
    allowed_mimes: string;
    max_size_kb: number;
}

interface TrackWithDocs {
    id: number;
    academic_year_id: number;
    code: string;
    name: string;
    description: string | null;
    max_major_choices: number;
    allow_second_choice_spillover: boolean;
    is_free_override: boolean;
    wave_ids?: number[];
    documents: DocRequirement[];
}

interface ParentsInfo {
    father_name: string | null;
    father_phone: string | null;
    father_job: string | null;
    mother_name: string | null;
    mother_phone: string | null;
    mother_job: string | null;
    guardian_name: string | null;
    guardian_phone: string | null;
}

interface RegistrationInfo {
    id: number;
    registration_number: string | null;
    qr_token: string;
    wave_id: number;
    track_id: number;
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
    parents_json: ParentsInfo | null;
    custom_fields_json?: CustomFieldValues | null;
    submitted_at: string | null;
    revision_note: string | null;
}

interface MajorChoiceInfo {
    id: number;
    major_id: number;
    priority: number;
}

interface UploadedDocInfo {
    id: number;
    requirement_id: number;
    original_filename: string;
    mime_type: string;
    file_size_bytes: number;
    status: string;
    reviewer_note: string | null;
}

interface InvoiceInfo {
    id: number;
    invoice_number: string;
    purpose: string;
    amount: string;
    status: string;
    payment_method: string;
    expires_at: string | null;
    paid_at: string | null;
}

interface PaymentInfo {
    id: number;
    provider: string;
    external_reference: string | null;
    amount_paid: string;
    verified_at: string | null;
    rejection_reason: string | null;
    created_at: string;
}

interface ReregistrationInfo {
    id: number;
    status: string;
    applicant_note: string | null;
    confirmed_at: string | null;
    verified_at: string | null;
    admin_note: string | null;
}

interface PortalProps {
    schoolDetail: SchoolDetail;
    activeYear: AcademicYearInfo | null;
    openWaves: WaveInfo[];
    majors: MajorInfo[];
    tracks: TrackWithDocs[];
    registration: RegistrationInfo | null;
    majorChoices: MajorChoiceInfo[];
    uploadedDocuments: UploadedDocInfo[];
    invoice: InvoiceInfo | null;
    payments: PaymentInfo[];
    requiresPayment: boolean;
    reregistration: ReregistrationInfo | null;
    acceptedMajor: MajorInfo | null;
    qrSvg: string | null;
    formFields?: FormFieldItem[];
    formConfig?: FormConfigData;
    announcementEnabled?: boolean;
    helpdeskWhatsapp?: string | null;
}

const STATUS_META: Record<string, { label: string; color: string; desc: string }> = {
    draft: {
        label: 'Draft — Belum Dikirim',
        color: '#fe9365',
        desc: 'Lengkapi pilihan jurusan, biodata, dan unggah berkas wajib lalu klik Kirim Pendaftaran.',
    },
    pending_payment: {
        label: 'Menunggu Pembayaran',
        color: '#fe9365',
        desc: 'Selesaikan pembayaran biaya pendaftaran dan unggah bukti transfer pada langkah Pembayaran.',
    },
    submitted: {
        label: 'Terkirim — Menunggu Verifikasi',
        color: '#01a9ac',
        desc: 'Formulir Anda sudah diterima sistem dan sedang antre untuk diverifikasi panitia.',
    },
    under_review: {
        label: 'Sedang Diverifikasi Panitia',
        color: '#2dcee3',
        desc: 'Panitia sedang memeriksa kesesuaian biodata dan berkas unggahan Anda.',
    },
    revision_required: {
        label: 'Perlu Revisi Berkas / Biodata',
        color: '#fe5d70',
        desc: 'Ada catatan revisi dari panitia. Perbaiki data atau unggah ulang berkas lalu kirim kembali.',
    },
    verified: {
        label: 'Terverifikasi Lengkap',
        color: '#0ac282',
        desc: 'Berkas Anda dinyatakan valid dan sedang menunggu penetapan penerimaan oleh panitia.',
    },
    accepted: {
        label: 'Diterima',
        color: '#0ac282',
        desc: 'Selamat, pendaftaran Anda telah dinyatakan diterima! Unduh Surat Keterangan Diterima di bawah ini.',
    },
    reregistered: {
        label: 'Diterima & Daftar Ulang Selesai',
        color: '#0ac282',
        desc: 'Proses pendaftaran dan daftar ulang Anda telah tuntas.',
    },
    rejected: {
        label: 'Belum Diterima',
        color: '#fe5d70',
        desc: 'Pendaftaran tidak dapat dilanjutkan. Hubungi panitia SPMB untuk informasi lebih lanjut.',
    },
};

function formatRupiah(amount: string | number): string {
    const num = Number(amount);
    if (Number.isNaN(num) || num <= 0) return 'Gratis';
    return `Rp ${num.toLocaleString('id-ID')}`;
}

export default function Portal({
    schoolDetail,
    activeYear,
    openWaves,
    majors,
    tracks,
    registration,
    majorChoices,
    uploadedDocuments,
    invoice,
    payments,
    requiresPayment,
    reregistration,
    acceptedMajor,
    qrSvg,
    formFields = [],
    formConfig,
    announcementEnabled = true,
    helpdeskWhatsapp = null,
}: PortalProps) {
    const page = usePage<SharedProps>();
    const { auth, school } = page.props;
    const flashBag = (page as { flash?: Record<string, unknown> }).flash;
    const duplicateHelp =
        flashBag?.portal_duplicate_help && typeof flashBag.portal_duplicate_help === 'object'
            ? (flashBag.portal_duplicate_help as PortalDuplicateHelpFlash)
            : null;
    const duplicateHelpRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (duplicateHelp && duplicateHelpRef.current) {
            duplicateHelpRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [duplicateHelp]);
    const waHelpHref = buildWhatsAppUrl(
        helpdeskWhatsapp,
        `Halo Panitia SPMB ${school.school_name}, data NISN/NIK saya ternyata sudah tercatat sebelumnya. Mohon bantuannya untuk masuk kembali.`,
    );
    const theme = useTheme();
    const { formatDateRange, formatDateTime } = useDateFormat();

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
    const customFieldsBySection = (section: string) =>
        formFields.filter((f) => !f.is_system && f.is_visible && f.section === section);
    const allExtraCustomFields = useMemo(
        () => formFields.filter((f) => !f.is_system && f.is_visible && f.section === 'tambahan'),
        [formFields],
    );

    const uploadedByReq = useMemo(() => {
        const map = new Map<number, UploadedDocInfo>();
        for (const doc of uploadedDocuments) {
            map.set(doc.requirement_id, doc);
        }
        return map;
    }, [uploadedDocuments]);

    const currentTrack = useMemo(
        () => tracks.find((t) => t.id === (registration?.track_id ?? tracks[0]?.id)) ?? null,
        [tracks, registration],
    );

    const currentWave = useMemo(
        () => openWaves.find((w) => w.id === registration?.wave_id) ?? openWaves[0] ?? null,
        [openWaves, registration],
    );

    const requiredDocsComplete = useMemo(() => {
        if (!currentTrack) return false;
        const required = currentTrack.documents.filter((d) => d.is_required);
        return required.every((req) => {
            const up = uploadedByReq.get(req.id);
            return up && up.status !== 'revision_required' && up.status !== 'rejected';
        });
    }, [currentTrack, uploadedByReq]);

    const admissionCfg = schoolDetail.admission_config ?? school.admission_config;
    const reregistrationEnabled = admissionCfg?.reregistration_module_enabled ?? true;
    const majorSelectionEnabled = (admissionCfg?.major_selection_enabled ?? true) && majors.length > 0;
    const nisnVisible = isFieldVisible('nisn');
    const nisnRequired = isFieldRequired('nisn');

    const profileComplete = Boolean(
        registration &&
        (!nisnRequired || registration.nisn?.trim()) &&
        registration.phone_wa?.trim() &&
        registration.previous_school_name?.trim() &&
        registration.birth_place?.trim() &&
        registration.address_full?.trim(),
    );

    const initialStep = useMemo(() => {
        if (!registration) return 1;
        if (registration.status === 'pending_payment' && requiresPayment) return 5;
        if (registration.status === 'revision_required') return 3;
        if (registration.status === 'draft') {
            if (majorSelectionEnabled && majors.length > 1 && majorChoices.length === 0) return 1;
            if (!profileComplete) return 2;
            if (!requiredDocsComplete) return 3;
            return 4;
        }
        return 4;
    }, [
        registration,
        requiresPayment,
        majorSelectionEnabled,
        majors.length,
        majorChoices.length,
        profileComplete,
        requiredDocsComplete,
    ]);

    const [activeStep, setActiveStep] = useState<number>(() => {
        const fromUrl = readUrlIntParam('step', 0, 1, 5);
        if (fromUrl >= 1) {
            if (fromUrl > 1 && !registration) return 1;
            if (fromUrl === 5 && !requiresPayment) return initialStep;
            return fromUrl;
        }
        return initialStep;
    });

    useScrollMemory(page.url, Boolean(auth.user));

    useLastViewQuerySync({ step: registration ? activeStep : null }, { audience: 'applicant' });

    useEffect(() => {
        const fromUrl = readUrlIntParam('step', 0, 1, 5);
        if (fromUrl >= 1) {
            if (fromUrl > 1 && !registration) return;
            if (fromUrl === 5 && !requiresPayment) return;
            setActiveStep((prev) => (prev === fromUrl ? prev : fromUrl));
        }
    }, [page.url, registration, requiresPayment]);
    const [uploadingReqId, setUploadingReqId] = useState<number | null>(null);
    const [uploadError, setUploadError] = useState<string | null>(null);

    const steps = useMemo(() => {
        const base = [
            { id: 1, title: majorSelectionEnabled ? 'Gelombang & Jurusan' : 'Gelombang & Jalur', icon: GraduationCap },
            { id: 2, title: 'Biodata & Wali', icon: UserIcon },
            { id: 3, title: 'Unggah Berkas', icon: FileCheck2 },
            { id: 4, title: 'Review & Kirim', icon: Send },
        ];
        if (requiresPayment) {
            base.push({ id: 5, title: 'Pembayaran', icon: CreditCard });
        }
        return base;
    }, [requiresPayment, majorSelectionEnabled]);

    // Step 1 Form
    const initialWaveId = registration?.wave_id ?? openWaves[0]?.id ?? 0;
    const initialTracksForWave = tracks.filter(
        (t) => !t.wave_ids || t.wave_ids.length === 0 || t.wave_ids.includes(initialWaveId),
    );
    const startForm = useForm({
        wave_id: initialWaveId,
        track_id: registration?.track_id ?? initialTracksForWave[0]?.id ?? tracks[0]?.id ?? 0,
        major_ids: !majorSelectionEnabled
            ? ([] as number[])
            : majorChoices.length > 0
              ? majorChoices.map((c) => c.major_id)
              : majors[0]
                ? [majors[0].id]
                : ([] as number[]),
    });

    const availableTracksForStep1 = useMemo(
        () =>
            tracks.filter((t) => !t.wave_ids || t.wave_ids.length === 0 || t.wave_ids.includes(startForm.data.wave_id)),
        [tracks, startForm.data.wave_id],
    );

    const selectedTrackForStep1 = useMemo(
        () =>
            availableTracksForStep1.find((t) => t.id === startForm.data.track_id) ?? availableTracksForStep1[0] ?? null,
        [availableTracksForStep1, startForm.data.track_id],
    );

    const selectedWaveForStep1 = useMemo(
        () => openWaves.find((w) => w.id === startForm.data.wave_id) ?? openWaves[0] ?? null,
        [openWaves, startForm.data.wave_id],
    );

    const step1IsPaidPreview = Boolean(
        schoolDetail.payment_module_enabled &&
        selectedWaveForStep1?.is_paid_registration &&
        !selectedTrackForStep1?.is_free_override &&
        Number(selectedWaveForStep1?.registration_fee ?? 0) > 0,
    );

    function toggleMajorChoice(majorId: number) {
        const maxChoices = Math.max(1, selectedTrackForStep1?.max_major_choices ?? 1);
        const current = startForm.data.major_ids;
        if (current.includes(majorId)) {
            startForm.setData(
                'major_ids',
                current.filter((id) => id !== majorId),
            );
            return;
        }
        if (current.length >= maxChoices) {
            startForm.setData('major_ids', [...current.slice(0, maxChoices - 1), majorId]);
        } else {
            startForm.setData('major_ids', [...current, majorId]);
        }
    }

    function submitStep1(e: FormEvent) {
        e.preventDefault();
        startForm.post('/portal/registrations', {
            preserveScroll: true,
            onSuccess: () => setActiveStep(2),
        });
    }

    // Step 2 Form
    const profileForm = useForm({
        full_name: registration?.full_name ?? auth.user?.name ?? '',
        nisn: registration?.nisn ?? '',
        nik: registration?.nik ?? '',
        gender: registration?.gender ?? 'L',
        birth_place: registration?.birth_place ?? '',
        birth_date: registration?.birth_date ?? '',
        religion: registration?.religion ?? 'Islam',
        phone_wa: registration?.phone_wa ?? auth.user?.phone ?? '',
        address_full: registration?.address_full ?? '',
        previous_school_name: registration?.previous_school_name ?? '',
        previous_school_npsn: registration?.previous_school_npsn ?? '',
        graduation_year: (registration?.graduation_year ?? new Date().getFullYear()) as number | null,
        father_name: registration?.parents_json?.father_name ?? '',
        father_phone: registration?.parents_json?.father_phone ?? '',
        father_job: registration?.parents_json?.father_job ?? '',
        mother_name: registration?.parents_json?.mother_name ?? '',
        mother_phone: registration?.parents_json?.mother_phone ?? '',
        mother_job: registration?.parents_json?.mother_job ?? '',
        guardian_name: registration?.parents_json?.guardian_name ?? '',
        guardian_phone: registration?.parents_json?.guardian_phone ?? '',
        custom_fields: (registration?.custom_fields_json ?? {}) as CustomFieldValues,
    });

    function submitStep2(e: FormEvent) {
        e.preventDefault();
        if (!registration) return;
        profileForm.put(`/portal/registrations/${registration.id}/profile`, {
            preserveScroll: true,
            onSuccess: () => setActiveStep(3),
        });
    }

    // Step 3 Upload handler
    function handleDocumentUpload(reqId: number, event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file || !registration) return;

        setUploadingReqId(reqId);
        setUploadError(null);

        router.post(
            `/portal/registrations/${registration.id}/documents/${reqId}`,
            { file },
            {
                forceFormData: true,
                preserveScroll: true,
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setUploadError(typeof first === 'string' ? first : 'Gagal mengunggah berkas.');
                },
                onFinish: () => {
                    setUploadingReqId(null);
                    event.target.value = '';
                },
            },
        );
    }

    // Step 4 Final Submit
    const submitForm = useForm({});
    function handleFinalSubmit() {
        if (!registration) return;
        submitForm.post(`/portal/registrations/${registration.id}/submit`, {
            preserveScroll: true,
            onSuccess: () => {
                if (requiresPayment) {
                    setActiveStep(5);
                }
            },
        });
    }

    // Step 5 Payment Proof Upload
    const paymentForm = useForm<{ proof: File | null; external_reference: string }>({
        proof: null,
        external_reference: '',
    });

    // Konfirmasi Daftar Ulang (setelah dinyatakan diterima)
    const reregForm = useForm({
        applicant_note: reregistration?.applicant_note ?? '',
    });

    function submitReregistration(e: FormEvent) {
        e.preventDefault();
        if (!registration) return;
        reregForm.post(`/portal/registrations/${registration.id}/reregister`, { preserveScroll: true });
    }

    function submitPaymentProof(e: FormEvent) {
        e.preventDefault();
        if (!registration || !paymentForm.data.proof) return;
        paymentForm.post(`/portal/registrations/${registration.id}/payment-proof`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                paymentForm.reset();
            },
        });
    }

    const canEditStep1 = !registration || registration.status === 'draft';
    const canEditProfile =
        !registration || registration.status === 'draft' || registration.status === 'revision_required';
    const canUploadDocs =
        Boolean(registration) &&
        (registration?.status === 'draft' ||
            registration?.status === 'revision_required' ||
            registration?.status === 'pending_payment');
    const canSubmitFinal =
        Boolean(registration) && (registration?.status === 'draft' || registration?.status === 'revision_required');

    const statusInfo = registration ? (STATUS_META[registration.status] ?? STATUS_META.draft) : null;

    const majorMap = useMemo(() => new Map(majors.map((m) => [m.id, m])), [majors]);

    return (
        <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
            <Head title={`Portal Calon Murid — ${schoolDetail.school_name}`} />

            {/* Sticky Adminty-Style Header */}
            <header
                className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--surface-navbar)] print:hidden"
                style={{ boxShadow: 'var(--shadow-navbar)' }}
            >
                <div className="mx-auto flex h-[60px] max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
                    <div className="flex items-center gap-3">
                        {school.app_logo_url || school.school_logo_url ? (
                            <img
                                src={(school.app_logo_url || school.school_logo_url) as string}
                                alt={schoolDetail.school_name}
                                className="h-9 w-9 shrink-0 rounded-[5px] border border-[var(--border-default)] bg-white object-contain p-0.5"
                            />
                        ) : (
                            <span className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-[#01a9ac] text-white">
                                <GraduationCap className="h-5 w-5" />
                            </span>
                        )}
                        <div>
                            <div className="text-[14px] leading-tight font-bold text-[var(--text-heading)]">
                                {schoolDetail.school_name}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                                {school.app_name || 'Portal Calon Murid'} {activeYear ? `· TA ${activeYear.name}` : ''}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            href="/"
                            className="hidden items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] hover:border-[#01a9ac] hover:text-[#01a9ac] sm:inline-flex"
                        >
                            <Home className="h-3.5 w-3.5" />
                            <span>Beranda</span>
                        </Link>

                        <NotificationBellDropdown
                            audience="applicant"
                            initialUnread={page.props.notificationsSummary?.unread_count ?? 0}
                            enabled={Boolean(auth.user)}
                        />

                        <Link
                            href="/portal/profile"
                            title="Profil Saya"
                            aria-label="Profil Saya"
                            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] px-2 text-[12px] font-semibold text-[var(--text-heading)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]"
                        >
                            {auth.user?.avatar_url ? (
                                <img
                                    src={auth.user.avatar_url}
                                    alt={auth.user.name}
                                    className="h-6 w-6 rounded-[4px] object-cover"
                                />
                            ) : (
                                <UserIcon className="h-3.5 w-3.5 text-[#01a9ac]" />
                            )}
                            <span className="hidden sm:inline">Profil</span>
                        </Link>

                        <button
                            type="button"
                            disabled={theme.globalEnforced}
                            onClick={theme.toggleQuickTheme}
                            aria-label="Ganti Mode Tema"
                            title={
                                theme.globalEnforced
                                    ? 'Tema ditetapkan oleh pengaturan sekolah'
                                    : theme.resolvedTheme === 'dark'
                                      ? 'Beralih ke Mode Terang'
                                      : 'Beralih ke Mode Gelap'
                            }
                            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--border-default)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:opacity-60"
                        >
                            {theme.resolvedTheme === 'dark' ? (
                                <Moon className="h-4 w-4 text-[#2dcee3]" />
                            ) : (
                                <Sun className="h-4 w-4 text-[#fe9365]" />
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                clearScrollMemory();
                                router.post('/logout');
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#fe5d70] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                            <span>Keluar</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="animate-page-enter mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6">
                {/* Applicant Greeting & Status Banner */}
                <section
                    className="rounded-[5px] bg-[var(--surface-card)] p-5"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <p className="m-0 text-[12px] font-semibold tracking-wider text-[#01a9ac] uppercase">
                                Halo, {auth.user?.name}
                            </p>
                            <h1 className="mt-1 mb-1 text-[20px] font-bold text-[var(--text-heading)]">
                                {formConfig?.form_title || 'Formulir Pendaftaran Murid Baru Online'}
                            </h1>
                            <p className="m-0 text-[13px] text-[var(--text-muted)]">
                                {statusInfo
                                    ? statusInfo.desc
                                    : formConfig?.form_subtitle ||
                                      'Mulai pendaftaran dengan memilih gelombang, jalur, dan pilihan jurusan Anda.'}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {statusInfo && (
                                <span
                                    className="rounded-[4px] px-3 py-1 text-[12px] font-semibold text-white"
                                    style={{ backgroundColor: statusInfo.color }}
                                >
                                    {statusInfo.label}
                                </span>
                            )}
                            {!requiresPayment && registration && (
                                <span className="rounded-[4px] bg-[#0ac282]/15 px-3 py-1 text-[12px] font-semibold text-[#0ac282]">
                                    Gratis
                                </span>
                            )}
                            {registration && (
                                <>
                                    <Link
                                        href={`/portal/registrations/${registration.id}/form-print`}
                                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] border border-[#01a9ac] px-3 py-1 text-[12px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac] hover:text-white print:hidden"
                                    >
                                        <Printer className="h-3.5 w-3.5" />
                                        <span>Cetak Formulir</span>
                                    </Link>
                                    <a
                                        href={`/portal/registrations/${registration.id}/form.pdf?download=1`}
                                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] bg-[#404E67] px-3 py-1 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 print:hidden"
                                    >
                                        <Download className="h-3.5 w-3.5" />
                                        <span>Simpan PDF</span>
                                    </a>
                                </>
                            )}
                        </div>
                    </div>

                    {formConfig?.form_intro_notice && (
                        <div className="mt-4 flex items-start gap-2.5 rounded-[4px] border-l-4 border-[#01a9ac] bg-[#01a9ac]/10 p-3.5 text-[12.5px]">
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                            <p className="m-0 leading-relaxed text-[var(--text-primary)]">
                                {formConfig.form_intro_notice}
                            </p>
                        </div>
                    )}

                    {registration?.status === 'revision_required' && registration.revision_note && (
                        <div className="mt-4 flex items-start gap-2.5 rounded-[4px] border-l-4 border-[#fe5d70] bg-[#fe5d70]/10 p-3.5 text-[13px]">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#fe5d70]" />
                            <div>
                                <div className="font-bold text-[#fe5d70]">Catatan Revisi Panitia:</div>
                                <p className="mt-0.5 mb-0">{registration.revision_note}</p>
                            </div>
                        </div>
                    )}
                </section>

                {/* Status Diterima & Konfirmasi Daftar Ulang */}
                {registration && (registration.status === 'accepted' || registration.status === 'reregistered') && (
                    <section
                        className="rounded-[5px] border border-[#0ac282]/50 bg-[var(--surface-card)] p-5"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <div className="text-[12px] font-bold tracking-wider text-[#0ac282] uppercase">
                                    Selamat! Pendaftaran Anda Diterima
                                </div>
                                <h2 className="mt-1 mb-1 text-[18px] font-bold text-[var(--text-heading)]">
                                    {acceptedMajor
                                        ? `Diterima di Jurusan: ${acceptedMajor.name} (${acceptedMajor.code})`
                                        : `Diterima di ${schoolDetail.school_name}`}
                                </h2>
                                <p className="m-0 text-[13px] text-[var(--text-muted)]">
                                    {!reregistrationEnabled
                                        ? 'Pendaftaran Anda telah dinyatakan diterima. Silakan unduh Surat Keterangan Diterima di samping.'
                                        : registration.status === 'reregistered'
                                          ? 'Daftar ulang Anda telah diverifikasi oleh panitia sekolah.'
                                          : reregistration?.status === 'confirmed'
                                            ? 'Konfirmasi daftar ulang Anda sudah terkirim dan menunggu pengesahan panitia.'
                                            : 'Konfirmasikan kesediaan daftar ulang Anda agar kursi pendaftaran tetap terjaga.'}
                                </p>
                            </div>
                            <span className="rounded-[4px] bg-[#0ac282] px-3 py-1 text-[12px] font-bold text-white uppercase">
                                {!reregistrationEnabled
                                    ? 'Diterima'
                                    : registration.status === 'reregistered'
                                      ? 'Daftar Ulang Sah'
                                      : reregistration?.status === 'confirmed'
                                        ? 'Menunggu Verifikasi Panitia'
                                        : 'Siap Daftar Ulang'}
                            </span>
                            <a
                                href={`/portal/registrations/${registration.id}/skl.pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#404E67] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                            >
                                <Download className="h-3.5 w-3.5" />
                                <span>Unduh Surat Diterima (PDF)</span>
                            </a>
                        </div>

                        {reregistrationEnabled &&
                            registration.status === 'accepted' &&
                            reregistration?.status !== 'confirmed' && (
                                <form
                                    onSubmit={submitReregistration}
                                    noValidate
                                    className="mt-4 flex flex-col gap-3 border-t border-[var(--border-default)] pt-4 sm:flex-row"
                                >
                                    <input
                                        type="text"
                                        value={reregForm.data.applicant_note}
                                        onChange={(e) => reregForm.setData('applicant_note', e.target.value)}
                                        placeholder="Catatan kehadiran daftar ulang (opsional, mis. ukuran seragam / jadwal hadir)..."
                                        className="flex-1 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#0ac282]"
                                    />
                                    <button
                                        type="submit"
                                        disabled={reregForm.processing}
                                        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#0ac282] px-5 py-2 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                                    >
                                        <CheckCircle2 className="h-4 w-4" />
                                        <span>
                                            {reregForm.processing ? 'Mengirim...' : 'Konfirmasi Daftar Ulang Sekarang'}
                                        </span>
                                    </button>
                                </form>
                            )}
                    </section>
                )}

                {/* Kartu Bukti Pendaftaran Sementara (setelah submit) */}
                {registration?.registration_number && (
                    <section
                        className="overflow-hidden rounded-[5px] border border-[#01a9ac]/40 bg-[var(--surface-card)]"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#404E67] to-[#01a9ac] px-5 py-3.5 text-white">
                            <div className="flex items-center gap-2.5">
                                <QrCode className="h-5 w-5" />
                                <div>
                                    <div className="text-[14px] font-bold">Kartu Bukti Pendaftaran Sementara</div>
                                    <div className="text-[11px] text-white/80">
                                        {schoolDetail.school_name} {activeYear ? `· TA ${activeYear.name}` : ''}
                                    </div>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 print:hidden">
                                <a
                                    href={`/portal/registrations/${registration.id}/card.pdf`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    <span>Unduh Kartu PDF</span>
                                </a>
                                <Link
                                    href={`/verifikasi/${registration.qr_token}`}
                                    className="inline-flex items-center gap-1.5 rounded-[2px] bg-white/15 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-white/25"
                                >
                                    <QrCode className="h-3.5 w-3.5" />
                                    <span>Verifikasi QR</span>
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => window.print()}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#404E67] hover:opacity-90"
                                >
                                    <Printer className="h-3.5 w-3.5" />
                                    <span>Cetak</span>
                                </button>
                            </div>
                        </div>

                        <div className="flex flex-col items-start gap-5 p-5 sm:flex-row sm:items-center">
                            {qrSvg && (
                                <div
                                    className="shrink-0 overflow-hidden rounded-[4px] border border-[var(--border-default)] bg-white p-1.5"
                                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                                />
                            )}
                            <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                <div>
                                    <div className="text-[11px] text-[var(--text-muted)] uppercase">
                                        No. Pendaftaran
                                    </div>
                                    <div className="mt-0.5 font-mono text-[15px] font-bold text-[#01a9ac]">
                                        {registration.registration_number}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--text-muted)] uppercase">Nama / NISN</div>
                                    <div className="mt-0.5 text-[13px] font-semibold text-[var(--text-heading)]">
                                        {registration.full_name}
                                    </div>
                                    <div className="text-[12px] text-[var(--text-muted)]">
                                        NISN: {registration.nisn || '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--text-muted)] uppercase">
                                        Jalur & Gelombang
                                    </div>
                                    <div className="mt-0.5 text-[13px] font-semibold">{currentTrack?.name ?? '—'}</div>
                                    <div className="text-[12px] text-[var(--text-muted)]">
                                        {currentWave?.name ?? '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--text-muted)] uppercase">
                                        Pilihan Jurusan
                                    </div>
                                    <ul className="mt-0.5 mb-0 list-none space-y-0.5 p-0 text-[12px] font-semibold">
                                        {majorChoices.map((c) => {
                                            const m = majorMap.get(c.major_id);
                                            return (
                                                <li key={c.id}>
                                                    #{c.priority} {m ? `${m.code} — ${m.name}` : c.major_id}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </section>
                )}

                {/* Dynamic Multi-Step Wizard Navigation (Mobile horizontal scroll rail + Desktop balanced grid) */}
                <nav
                    className={`flex gap-2 overflow-x-auto rounded-[5px] bg-[var(--surface-card)] p-2.5 sm:grid sm:overflow-visible sm:p-3 print:hidden ${
                        steps.length === 5 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
                    }`}
                    style={{
                        boxShadow: 'var(--shadow-card)',
                    }}
                >
                    {steps.map((step) => {
                        const Icon = step.icon;
                        const active = activeStep === step.id;
                        const locked = step.id > 1 && !registration;
                        return (
                            <button
                                key={step.id}
                                type="button"
                                disabled={locked}
                                onClick={() => setActiveStep(step.id)}
                                className={`flex min-h-[44px] min-w-[128px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] px-3 py-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-45 sm:min-w-0 sm:shrink sm:px-2 ${
                                    active
                                        ? 'bg-[#01a9ac] text-white'
                                        : 'bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:text-[#01a9ac]'
                                }`}
                            >
                                <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                        active ? 'bg-white/20 text-white' : 'bg-[#01a9ac]/15 text-[#01a9ac]'
                                    }`}
                                >
                                    {step.id}
                                </span>
                                <Icon className="hidden h-4 w-4 shrink-0 md:block" />
                                <span className="text-[12px] font-semibold">{step.title}</span>
                            </button>
                        );
                    })}
                </nav>

                {/* STEP 1: Gelombang, Jalur & Pilihan Jurusan */}
                {activeStep === 1 && (
                    <section
                        className="rounded-[5px] bg-[var(--surface-card)] p-6 print:hidden"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <h2 className="mt-0 mb-1 text-[16px] font-semibold text-[var(--text-heading)]">
                            Langkah 1: Pilih Gelombang, Jalur & Jurusan
                        </h2>
                        <p className="mt-0 mb-5 text-[13px] text-[var(--text-muted)]">
                            Tentukan gelombang pendaftaran yang aktif, jalur seleksi, serta urutan prioritas jurusan.
                        </p>

                        {openWaves.length === 0 ? (
                            <div className="rounded-[4px] border-l-4 border-[#fe9365] bg-[#fe9365]/10 p-4 text-[13px]">
                                Belum ada gelombang pendaftaran yang sedang dibuka saat ini. Silakan periksa kembali
                                jadwal SPMB pada halaman beranda.
                            </div>
                        ) : (
                            <form onSubmit={submitStep1} noValidate className="space-y-5">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <div>
                                        <label
                                            htmlFor="wave_id"
                                            className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Gelombang Pendaftaran
                                        </label>
                                        <CustomSelect
                                            id="wave_id"
                                            disabled={!canEditStep1}
                                            value={String(startForm.data.wave_id)}
                                            onChange={(val) => {
                                                const nextWaveId = Number(val);
                                                const nextTracks = tracks.filter(
                                                    (t) =>
                                                        !t.wave_ids ||
                                                        t.wave_ids.length === 0 ||
                                                        t.wave_ids.includes(nextWaveId),
                                                );
                                                const stillValid = nextTracks.some(
                                                    (t) => t.id === startForm.data.track_id,
                                                );
                                                const nextTrack = stillValid
                                                    ? nextTracks.find((t) => t.id === startForm.data.track_id)
                                                    : nextTracks[0];
                                                const maxC = Math.max(1, nextTrack?.max_major_choices ?? 1);
                                                startForm.setData({
                                                    ...startForm.data,
                                                    wave_id: nextWaveId,
                                                    track_id: nextTrack?.id ?? 0,
                                                    major_ids: startForm.data.major_ids.slice(0, maxC),
                                                });
                                            }}
                                            options={openWaves.map((wave) => ({
                                                value: String(wave.id),
                                                label: `${wave.name} (${formatDateRange(wave.registration_start_date, wave.registration_end_date)})${
                                                    schoolDetail.payment_module_enabled && wave.is_paid_registration
                                                        ? ` — ${formatRupiah(wave.registration_fee)}`
                                                        : ' — Gratis'
                                                }`,
                                            }))}
                                        />
                                        {startForm.errors.wave_id && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {startForm.errors.wave_id}
                                            </p>
                                        )}
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="track_id"
                                            className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]"
                                        >
                                            Jalur Pendaftaran
                                        </label>
                                        <CustomSelect
                                            id="track_id"
                                            disabled={!canEditStep1}
                                            value={String(startForm.data.track_id)}
                                            onChange={(val) => {
                                                const nextId = Number(val);
                                                const nextTrack = availableTracksForStep1.find((t) => t.id === nextId);
                                                const maxC = Math.max(1, nextTrack?.max_major_choices ?? 1);
                                                startForm.setData({
                                                    ...startForm.data,
                                                    track_id: nextId,
                                                    major_ids: startForm.data.major_ids.slice(0, maxC),
                                                });
                                            }}
                                            options={availableTracksForStep1.map((track) => ({
                                                value: String(track.id),
                                                label: majorSelectionEnabled
                                                    ? `${track.name} (Maks. ${track.max_major_choices} pilihan jurusan)`
                                                    : track.name,
                                            }))}
                                        />
                                        {startForm.errors.track_id && (
                                            <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                                {startForm.errors.track_id}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {selectedTrackForStep1 && (
                                    <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5 text-[12px]">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-semibold text-[var(--text-heading)]">
                                                Info Jalur {selectedTrackForStep1.name}
                                            </span>
                                            <span
                                                className={`rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold text-white ${
                                                    step1IsPaidPreview ? 'bg-[#fe9365]' : 'bg-[#0ac282]'
                                                }`}
                                            >
                                                {step1IsPaidPreview && selectedWaveForStep1
                                                    ? `Biaya Pendaftaran ${formatRupiah(selectedWaveForStep1.registration_fee)}`
                                                    : 'Biaya Pendaftaran: Gratis'}
                                            </span>
                                        </div>
                                        {selectedTrackForStep1.description && (
                                            <p className="mt-1.5 mb-0 text-[var(--text-muted)]">
                                                {selectedTrackForStep1.description}
                                            </p>
                                        )}
                                    </div>
                                )}

                                {majorSelectionEnabled && (
                                    <div>
                                        <div className="mb-2 flex items-center justify-between">
                                            <span className="text-[13px] font-semibold text-[var(--text-heading)]">
                                                Pilih Jurusan / Peminatan (Maksimal{' '}
                                                {selectedTrackForStep1?.max_major_choices ?? 1} Pilihan)
                                            </span>
                                            <span className="text-[12px] text-[var(--text-muted)]">
                                                Terpilih: {startForm.data.major_ids.length}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            {majors.map((major) => {
                                                const priorityIdx = startForm.data.major_ids.indexOf(major.id);
                                                const selected = priorityIdx !== -1;
                                                return (
                                                    <button
                                                        key={major.id}
                                                        type="button"
                                                        disabled={!canEditStep1}
                                                        onClick={() => toggleMajorChoice(major.id)}
                                                        className={`flex cursor-pointer items-center justify-between rounded-[4px] border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                                                            selected
                                                                ? 'border-[#01a9ac] bg-[#01a9ac]/10'
                                                                : 'border-[var(--border-default)] hover:border-[#01a9ac]/60'
                                                        }`}
                                                    >
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <span className="rounded-[4px] bg-[#404E67] px-2 py-0.5 text-[11px] font-bold text-white">
                                                                    {major.code}
                                                                </span>
                                                                <span className="text-[13px] font-semibold text-[var(--text-heading)]">
                                                                    {major.name}
                                                                </span>
                                                            </div>
                                                            <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                                                                Daya tampung: {major.total_quota} kursi
                                                            </div>
                                                        </div>

                                                        {selected && (
                                                            <span className="shrink-0 rounded-full bg-[#01a9ac] px-2.5 py-0.5 text-[11px] font-bold text-white">
                                                                Pilihan {priorityIdx + 1}
                                                            </span>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        {startForm.errors.major_ids && (
                                            <p className="mt-1.5 mb-0 text-[12px] text-[#fe5d70]">
                                                {startForm.errors.major_ids}
                                            </p>
                                        )}
                                    </div>
                                )}

                                <div className="flex justify-end gap-3 border-t border-[var(--border-default)] pt-4">
                                    {canEditStep1 ? (
                                        <button
                                            type="submit"
                                            disabled={startForm.processing}
                                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                                        >
                                            <span>
                                                {startForm.processing ? 'Menyimpan...' : 'Simpan & Lanjut ke Biodata'}
                                            </span>
                                            {!startForm.processing && <ArrowRight className="h-4 w-4" />}
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => setActiveStep(2)}
                                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                                        >
                                            <span>Lanjut ke Biodata</span>
                                            <ArrowRight className="h-4 w-4" />
                                        </button>
                                    )}
                                </div>
                            </form>
                        )}
                    </section>
                )}

                {/* STEP 2: Biodata Siswa & Orang Tua/Wali */}
                {activeStep === 2 && registration && (
                    <section
                        className="rounded-[5px] bg-[var(--surface-card)] p-6 print:hidden"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <h2 className="mt-0 mb-1 text-[16px] font-semibold text-[var(--text-heading)]">
                            Langkah 2: {formConfig?.section_biodata_title || 'Biodata Calon Murid'} &{' '}
                            {formConfig?.section_orang_tua_title || 'Data Orang Tua / Wali'}
                        </h2>
                        <p className="mt-0 mb-5 text-[13px] text-[var(--text-muted)]">
                            {formConfig?.form_subtitle ||
                                'Isi data sesuai Kartu Keluarga (KK) dan Ijazah/Rapor jenjang sebelumnya.'}
                        </p>

                        {duplicateHelp && (
                            <div
                                ref={duplicateHelpRef}
                                role="alert"
                                className="mb-4 rounded-[4px] border border-[#fe9365]/40 border-l-[3px] border-l-[#fe9365] bg-[#fe9365]/10 px-3.5 py-3 text-[12.5px]"
                            >
                                <div className="font-semibold text-[var(--text-heading)]">
                                    Data {duplicateHelp.field.toUpperCase()} ({duplicateHelp.value}) Sudah Tercatat
                                    Sebelumnya
                                </div>
                                <p className="mt-0.5 mb-2.5 leading-snug text-[var(--text-muted)]">
                                    {duplicateHelp.message}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => router.post('/logout')}
                                        className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                                    >
                                        <LogOut className="h-3.5 w-3.5" />
                                        <span>Keluar & Masuk ke Akun Lama</span>
                                    </button>
                                    {waHelpHref && (
                                        <a
                                            href={waHelpHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 py-1 text-[12px] font-semibold text-white hover:opacity-90"
                                        >
                                            <WhatsAppIcon className="h-3.5 w-3.5" />
                                            <span>Tanya Panitia via WA</span>
                                        </a>
                                    )}
                                </div>
                            </div>
                        )}

                        <form onSubmit={submitStep2} noValidate className="space-y-6">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                <div className="sm:col-span-2">
                                    <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                        {fieldLabel('full_name', 'Nama Lengkap')} *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        disabled={!canEditProfile}
                                        value={profileForm.data.full_name}
                                        onChange={(e) => profileForm.setData('full_name', e.target.value)}
                                        placeholder={fieldPlaceholder('full_name', 'Sesuai Ijazah / Kartu Keluarga')}
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                    />
                                    {fieldHelp('full_name') && (
                                        <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                            {fieldHelp('full_name')}
                                        </p>
                                    )}
                                    {profileForm.errors.full_name && (
                                        <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                            {profileForm.errors.full_name}
                                        </p>
                                    )}
                                </div>

                                {nisnVisible && (
                                    <div>
                                        <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                            {fieldLabel('nisn', 'NISN')} {nisnRequired ? '*' : '(Opsional)'}
                                        </label>
                                        <NumericInput
                                            required={nisnRequired}
                                            disabled={!canEditProfile}
                                            exactLength={10}
                                            showCounter
                                            value={profileForm.data.nisn}
                                            onChange={(digits) => profileForm.setData('nisn', digits)}
                                            placeholder={fieldPlaceholder('nisn', '10 digit angka NISN')}
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                        />
                                        {profileForm.errors.nisn && (
                                            <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                {profileForm.errors.nisn}
                                            </p>
                                        )}
                                    </div>
                                )}

                                {isFieldVisible('nik') && (
                                    <div>
                                        <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                            {fieldLabel('nik', 'NIK')} {isFieldRequired('nik') ? '*' : ''}
                                        </label>
                                        <NumericInput
                                            required={isFieldRequired('nik')}
                                            disabled={!canEditProfile}
                                            exactLength={16}
                                            showCounter
                                            value={profileForm.data.nik}
                                            onChange={(digits) => profileForm.setData('nik', digits)}
                                            placeholder={fieldPlaceholder('nik', '16 digit angka NIK')}
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                        />
                                        {profileForm.errors.nik && (
                                            <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                {profileForm.errors.nik}
                                            </p>
                                        )}
                                    </div>
                                )}

                                <div>
                                    <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                        {fieldLabel('gender', 'Jenis Kelamin')} *
                                    </label>
                                    <CustomSelect
                                        disabled={!canEditProfile}
                                        value={profileForm.data.gender}
                                        onChange={(val) => profileForm.setData('gender', val)}
                                        options={[
                                            { value: 'L', label: 'Laki-laki' },
                                            { value: 'P', label: 'Perempuan' },
                                        ]}
                                    />
                                    {profileForm.errors.gender && (
                                        <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                            {profileForm.errors.gender}
                                        </p>
                                    )}
                                </div>

                                {isFieldVisible('religion') && (
                                    <div>
                                        <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                            {fieldLabel('religion', 'Agama')} {isFieldRequired('religion') ? '*' : ''}
                                        </label>
                                        <CustomSelect
                                            disabled={!canEditProfile}
                                            value={profileForm.data.religion}
                                            onChange={(val) => profileForm.setData('religion', val)}
                                            options={[
                                                { value: 'Islam', label: 'Islam' },
                                                { value: 'Kristen', label: 'Kristen' },
                                                { value: 'Katolik', label: 'Katolik' },
                                                { value: 'Hindu', label: 'Hindu' },
                                                { value: 'Buddha', label: 'Buddha' },
                                                { value: 'Konghucu', label: 'Konghucu' },
                                            ]}
                                        />
                                        {profileForm.errors.religion && (
                                            <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                {profileForm.errors.religion}
                                            </p>
                                        )}
                                    </div>
                                )}

                                <div>
                                    <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                        {fieldLabel('birth_place', 'Tempat Lahir')} *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        disabled={!canEditProfile}
                                        value={profileForm.data.birth_place}
                                        onChange={(e) => profileForm.setData('birth_place', e.target.value)}
                                        placeholder={fieldPlaceholder('birth_place', 'Kota / Kabupaten kelahiran')}
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                    />
                                    {profileForm.errors.birth_place && (
                                        <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                            {profileForm.errors.birth_place}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                        {fieldLabel('birth_date', 'Tanggal Lahir')}
                                    </label>
                                    <DateInput
                                        disabled={!canEditProfile}
                                        value={profileForm.data.birth_date}
                                        onChange={(iso) => profileForm.setData('birth_date', iso)}
                                    />
                                    {profileForm.errors.birth_date && (
                                        <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                            {profileForm.errors.birth_date}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                        {fieldLabel('phone_wa', 'No. WhatsApp Aktif')} *
                                    </label>
                                    <NumericInput
                                        required
                                        disabled={!canEditProfile}
                                        maxLength={15}
                                        value={profileForm.data.phone_wa}
                                        onChange={(digits) => profileForm.setData('phone_wa', digits)}
                                        placeholder={fieldPlaceholder('phone_wa', '0812xxxxxxxx (angka saja)')}
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                    />
                                    {profileForm.errors.phone_wa && (
                                        <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                            {profileForm.errors.phone_wa}
                                        </p>
                                    )}
                                </div>

                                <div className="sm:col-span-2 lg:col-span-3">
                                    <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                        {fieldLabel('address_full', 'Alamat Lengkap (Sesuai KK / Domisili)')} *
                                    </label>
                                    <textarea
                                        rows={2}
                                        required
                                        disabled={!canEditProfile}
                                        value={profileForm.data.address_full}
                                        onChange={(e) => profileForm.setData('address_full', e.target.value)}
                                        placeholder={fieldPlaceholder(
                                            'address_full',
                                            'Jalan, RT/RW, Desa/Kelurahan, Kecamatan',
                                        )}
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                    />
                                    {profileForm.errors.address_full && (
                                        <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                            {profileForm.errors.address_full}
                                        </p>
                                    )}
                                </div>

                                <div className="border-t border-[var(--border-default)] pt-3 sm:col-span-2 lg:col-span-3">
                                    <h3 className="m-0 text-[14px] font-semibold text-[var(--text-heading)]">
                                        {formConfig?.section_asal_sekolah_title || 'Asal Sekolah (SMP/MTs)'}
                                    </h3>
                                </div>

                                <div className={isFieldVisible('previous_school_npsn') ? '' : 'sm:col-span-2'}>
                                    <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                        {fieldLabel('previous_school_name', 'Asal Sekolah (SMP/MTs)')} *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        disabled={!canEditProfile}
                                        value={profileForm.data.previous_school_name}
                                        onChange={(e) => profileForm.setData('previous_school_name', e.target.value)}
                                        placeholder={fieldPlaceholder(
                                            'previous_school_name',
                                            'Contoh: Nama SMP/MTs asal',
                                        )}
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                    />
                                    {fieldHelp('previous_school_name') && (
                                        <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                            {fieldHelp('previous_school_name')}
                                        </p>
                                    )}
                                    {profileForm.errors.previous_school_name && (
                                        <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                            {profileForm.errors.previous_school_name}
                                        </p>
                                    )}
                                </div>

                                {isFieldVisible('previous_school_npsn') && (
                                    <div>
                                        <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                            {fieldLabel('previous_school_npsn', 'NPSN Sekolah Asal')}{' '}
                                            {isFieldRequired('previous_school_npsn') ? '*' : ''}
                                        </label>
                                        <NumericInput
                                            required={isFieldRequired('previous_school_npsn')}
                                            disabled={!canEditProfile}
                                            exactLength={8}
                                            showCounter
                                            value={profileForm.data.previous_school_npsn}
                                            onChange={(digits) => profileForm.setData('previous_school_npsn', digits)}
                                            placeholder={fieldPlaceholder('previous_school_npsn', '8 digit angka NPSN')}
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                        />
                                        {profileForm.errors.previous_school_npsn && (
                                            <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                {profileForm.errors.previous_school_npsn}
                                            </p>
                                        )}
                                    </div>
                                )}

                                {isFieldVisible('graduation_year') && (
                                    <div>
                                        <label className="mb-1 block text-[12px] font-semibold text-[var(--text-heading)]">
                                            {fieldLabel('graduation_year', 'Tahun Lulus')}{' '}
                                            {isFieldRequired('graduation_year') ? '*' : ''}
                                        </label>
                                        <NumericInput
                                            required={isFieldRequired('graduation_year')}
                                            disabled={!canEditProfile}
                                            exactLength={4}
                                            showCounter
                                            value={
                                                profileForm.data.graduation_year
                                                    ? String(profileForm.data.graduation_year)
                                                    : ''
                                            }
                                            onChange={(digits) =>
                                                profileForm.setData('graduation_year', digits ? Number(digits) : null)
                                            }
                                            placeholder="2026"
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                        />
                                        {profileForm.errors.graduation_year && (
                                            <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                {profileForm.errors.graduation_year}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {(customFieldsBySection('biodata').length > 0 ||
                                customFieldsBySection('asal_sekolah').length > 0) && (
                                <div className="border-t border-[var(--border-default)] pt-4">
                                    <DynamicCustomFields
                                        disabled={!canEditProfile}
                                        fields={[
                                            ...customFieldsBySection('biodata'),
                                            ...customFieldsBySection('asal_sekolah'),
                                        ]}
                                        values={profileForm.data.custom_fields}
                                        onChange={(k, v) =>
                                            profileForm.setData('custom_fields', {
                                                ...profileForm.data.custom_fields,
                                                [k]: v,
                                            })
                                        }
                                    />
                                </div>
                            )}

                            <div className="border-t border-[var(--border-default)] pt-5">
                                <h3 className="mt-0 mb-3 text-[14px] font-semibold text-[var(--text-heading)]">
                                    {formConfig?.section_orang_tua_title || 'Data Orang Tua / Wali'}
                                </h3>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                    {isFieldVisible('father_name') && (
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                {fieldLabel('father_name', 'Nama Ayah')}{' '}
                                                {isFieldRequired('father_name') ? '*' : ''}
                                            </label>
                                            <input
                                                type="text"
                                                required={isFieldRequired('father_name')}
                                                disabled={!canEditProfile}
                                                value={profileForm.data.father_name}
                                                onChange={(e) => profileForm.setData('father_name', e.target.value)}
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                            />
                                            {profileForm.errors.father_name && (
                                                <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                    {profileForm.errors.father_name}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                    {isFieldVisible('father_phone') && (
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                {fieldLabel('father_phone', 'No. HP Ayah')}{' '}
                                                {isFieldRequired('father_phone') ? '*' : ''}
                                            </label>
                                            <NumericInput
                                                required={isFieldRequired('father_phone')}
                                                disabled={!canEditProfile}
                                                maxLength={15}
                                                value={profileForm.data.father_phone}
                                                onChange={(digits) => profileForm.setData('father_phone', digits)}
                                                placeholder="08xxxxxxxxxx"
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                            />
                                            {profileForm.errors.father_phone && (
                                                <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                    {profileForm.errors.father_phone}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                    {isFieldVisible('father_job') && (
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                {fieldLabel('father_job', 'Pekerjaan Ayah')}{' '}
                                                {isFieldRequired('father_job') ? '*' : ''}
                                            </label>
                                            <input
                                                type="text"
                                                required={isFieldRequired('father_job')}
                                                disabled={!canEditProfile}
                                                value={profileForm.data.father_job}
                                                onChange={(e) => profileForm.setData('father_job', e.target.value)}
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                            />
                                        </div>
                                    )}
                                    {isFieldVisible('mother_name') && (
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                {fieldLabel('mother_name', 'Nama Ibu')}{' '}
                                                {isFieldRequired('mother_name') ? '*' : ''}
                                            </label>
                                            <input
                                                type="text"
                                                required={isFieldRequired('mother_name')}
                                                disabled={!canEditProfile}
                                                value={profileForm.data.mother_name}
                                                onChange={(e) => profileForm.setData('mother_name', e.target.value)}
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                            />
                                            {profileForm.errors.mother_name && (
                                                <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                    {profileForm.errors.mother_name}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                    {isFieldVisible('mother_phone') && (
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                {fieldLabel('mother_phone', 'No. HP Ibu')}{' '}
                                                {isFieldRequired('mother_phone') ? '*' : ''}
                                            </label>
                                            <NumericInput
                                                required={isFieldRequired('mother_phone')}
                                                disabled={!canEditProfile}
                                                maxLength={15}
                                                value={profileForm.data.mother_phone}
                                                onChange={(digits) => profileForm.setData('mother_phone', digits)}
                                                placeholder="08xxxxxxxxxx"
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                            />
                                            {profileForm.errors.mother_phone && (
                                                <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                    {profileForm.errors.mother_phone}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                    {isFieldVisible('mother_job') && (
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                {fieldLabel('mother_job', 'Pekerjaan Ibu')}{' '}
                                                {isFieldRequired('mother_job') ? '*' : ''}
                                            </label>
                                            <input
                                                type="text"
                                                required={isFieldRequired('mother_job')}
                                                disabled={!canEditProfile}
                                                value={profileForm.data.mother_job}
                                                onChange={(e) => profileForm.setData('mother_job', e.target.value)}
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                            />
                                        </div>
                                    )}
                                    {isFieldVisible('guardian_name') && (
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                {fieldLabel('guardian_name', 'Nama Wali')}{' '}
                                                {isFieldRequired('guardian_name') ? '*' : ''}
                                            </label>
                                            <input
                                                type="text"
                                                required={isFieldRequired('guardian_name')}
                                                disabled={!canEditProfile}
                                                value={profileForm.data.guardian_name}
                                                onChange={(e) => profileForm.setData('guardian_name', e.target.value)}
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                            />
                                        </div>
                                    )}
                                    {isFieldVisible('guardian_phone') && (
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                {fieldLabel('guardian_phone', 'No. HP Wali')}{' '}
                                                {isFieldRequired('guardian_phone') ? '*' : ''}
                                            </label>
                                            <NumericInput
                                                required={isFieldRequired('guardian_phone')}
                                                disabled={!canEditProfile}
                                                maxLength={15}
                                                value={profileForm.data.guardian_phone}
                                                onChange={(digits) => profileForm.setData('guardian_phone', digits)}
                                                placeholder="08xxxxxxxxxx"
                                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                                            />
                                            {profileForm.errors.guardian_phone && (
                                                <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                                    {profileForm.errors.guardian_phone}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {customFieldsBySection('orang_tua').length > 0 && (
                                    <div className="mt-4">
                                        <DynamicCustomFields
                                            disabled={!canEditProfile}
                                            fields={customFieldsBySection('orang_tua')}
                                            values={profileForm.data.custom_fields}
                                            onChange={(k, v) =>
                                                profileForm.setData('custom_fields', {
                                                    ...profileForm.data.custom_fields,
                                                    [k]: v,
                                                })
                                            }
                                        />
                                    </div>
                                )}
                            </div>

                            {allExtraCustomFields.length > 0 && (
                                <div className="border-t border-[var(--border-default)] pt-5">
                                    <h3 className="mt-0 mb-3 text-[14px] font-semibold text-[var(--text-heading)]">
                                        {formConfig?.section_tambahan_title || 'Informasi Tambahan'}
                                    </h3>
                                    <DynamicCustomFields
                                        disabled={!canEditProfile}
                                        fields={allExtraCustomFields}
                                        values={profileForm.data.custom_fields}
                                        onChange={(k, v) =>
                                            profileForm.setData('custom_fields', {
                                                ...profileForm.data.custom_fields,
                                                [k]: v,
                                            })
                                        }
                                    />
                                    {profileForm.errors.custom_fields && (
                                        <p className="mt-1.5 mb-0 text-[12px] text-[#fe5d70]">
                                            {profileForm.errors.custom_fields}
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="flex items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
                                <button
                                    type="button"
                                    onClick={() => setActiveStep(1)}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold hover:border-[#01a9ac]"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                    <span>Kembali</span>
                                </button>
                                {canEditProfile ? (
                                    <button
                                        type="submit"
                                        disabled={profileForm.processing}
                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                                    >
                                        <span>
                                            {profileForm.processing ? 'Menyimpan...' : 'Simpan & Lanjut Unggah Berkas'}
                                        </span>
                                        {!profileForm.processing && <ArrowRight className="h-4 w-4" />}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setActiveStep(3)}
                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                                    >
                                        <span>Lanjut ke Berkas</span>
                                        <ArrowRight className="h-4 w-4" />
                                    </button>
                                )}
                            </div>
                        </form>
                    </section>
                )}

                {/* STEP 3: Unggah Berkas Persyaratan */}
                {activeStep === 3 && registration && currentTrack && (
                    <section
                        className="rounded-[5px] bg-[var(--surface-card)] p-6 print:hidden"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <h2 className="mt-0 mb-1 text-[16px] font-semibold text-[var(--text-heading)]">
                            Langkah 3: Unggah Berkas Persyaratan ({currentTrack.name})
                        </h2>
                        <p className="mt-0 mb-5 text-[13px] text-[var(--text-muted)]">
                            Semua berkas disimpan aman pada storage privat server sekolah dan hanya dapat diakses oleh
                            Anda dan panitia berwenang.
                        </p>

                        {uploadError && (
                            <div className="mb-4 rounded-[4px] border-l-4 border-[#fe5d70] bg-[#fe5d70]/10 px-4 py-3 text-[13px] text-[#fe5d70]">
                                {uploadError}
                            </div>
                        )}

                        <div className="space-y-3">
                            {currentTrack.documents.map((req) => {
                                const uploaded = uploadedByReq.get(req.id);
                                const isBusy = uploadingReqId === req.id;

                                return (
                                    <div
                                        key={req.id}
                                        className="flex flex-col justify-between gap-3 rounded-[4px] border border-[var(--border-default)] p-4 sm:flex-row sm:items-center"
                                    >
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <FileText className="h-4 w-4 text-[#01a9ac]" />
                                                <span className="text-[14px] font-semibold text-[var(--text-heading)]">
                                                    {req.label}
                                                </span>
                                                <span
                                                    className={`rounded-[4px] px-2 py-0.5 text-[10px] font-semibold text-white ${
                                                        req.is_required ? 'bg-[#fe5d70]' : 'bg-[#919aa3]'
                                                    }`}
                                                >
                                                    {req.is_required ? 'Wajib' : 'Opsional'}
                                                </span>
                                                {uploaded && (
                                                    <span
                                                        className={`rounded-[4px] px-2 py-0.5 text-[10px] font-semibold text-white ${
                                                            uploaded.status === 'approved'
                                                                ? 'bg-[#0ac282]'
                                                                : uploaded.status === 'revision_required' ||
                                                                    uploaded.status === 'rejected'
                                                                  ? 'bg-[#fe5d70]'
                                                                  : 'bg-[#01a9ac]'
                                                        }`}
                                                    >
                                                        {uploaded.status === 'approved'
                                                            ? 'Disetujui'
                                                            : uploaded.status === 'revision_required'
                                                              ? 'Perlu Revisi'
                                                              : uploaded.status === 'rejected'
                                                                ? 'Ditolak'
                                                                : 'Terunggah'}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-[12px] text-[var(--text-muted)]">
                                                Format: {req.allowed_mimes} · Maks {(req.max_size_kb / 1024).toFixed(1)}{' '}
                                                MB
                                            </div>
                                            {uploaded && (
                                                <div className="flex flex-wrap items-center gap-3 text-[12px]">
                                                    <span className="font-medium text-[#01a9ac]">
                                                        {uploaded.original_filename} (
                                                        {(uploaded.file_size_bytes / 1024).toFixed(0)} KB)
                                                    </span>
                                                    <a
                                                        href={`/portal/documents/${uploaded.id}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 font-semibold text-[var(--text-heading)] hover:text-[#01a9ac]"
                                                    >
                                                        <Download className="h-3.5 w-3.5" />
                                                        <span>Unduh / Cek</span>
                                                    </a>
                                                </div>
                                            )}
                                            {uploaded?.reviewer_note && (
                                                <p className="mt-1 mb-0 text-[12px] font-medium text-[#fe5d70]">
                                                    Catatan Verifikator: {uploaded.reviewer_note}
                                                </p>
                                            )}
                                        </div>

                                        {canUploadDocs && (
                                            <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#018e91]">
                                                <Upload className="h-3.5 w-3.5" />
                                                <span>
                                                    {isBusy ? 'Mengunggah...' : uploaded ? 'Ganti File' : 'Unggah File'}
                                                </span>
                                                <input
                                                    type="file"
                                                    disabled={isBusy}
                                                    onChange={(e) => handleDocumentUpload(req.id, e)}
                                                    className="hidden"
                                                />
                                            </label>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
                            <button
                                type="button"
                                onClick={() => setActiveStep(2)}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold hover:border-[#01a9ac]"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                <span>Kembali ke Biodata</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveStep(4)}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                            >
                                <span>Lanjut ke Review & Kirim</span>
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    </section>
                )}

                {/* STEP 4: Review & Finalisasi Kirim */}
                {activeStep === 4 && registration && (
                    <section
                        className="rounded-[5px] bg-[var(--surface-card)] p-6 print:hidden"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <h2 className="mt-0 mb-1 text-[16px] font-semibold text-[var(--text-heading)]">
                            Langkah 4: Review & Kirim Formulir Pendaftaran
                        </h2>
                        <p className="mt-0 mb-5 text-[13px] text-[var(--text-muted)]">
                            Pastikan seluruh data sudah benar sebelum mengirim formulir ke panitia verifikasi.
                        </p>

                        {/* Checklist Kelengkapan */}
                        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="flex items-center gap-2.5 rounded-[4px] border border-[var(--border-default)] p-3.5">
                                <CheckCircle2
                                    className={`h-5 w-5 shrink-0 ${!majorSelectionEnabled || majorChoices.length > 0 ? 'text-[#0ac282]' : 'text-[#919aa3]'}`}
                                />
                                <div>
                                    <div className="text-[13px] font-semibold">
                                        {majorSelectionEnabled ? 'Pilihan Jurusan' : 'Gelombang & Jalur'}
                                    </div>
                                    <div className="text-[11px] text-[var(--text-muted)]">
                                        {majorSelectionEnabled
                                            ? `${majorChoices.length} jurusan terpilih`
                                            : 'Siap kirim'}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2.5 rounded-[4px] border border-[var(--border-default)] p-3.5">
                                <CheckCircle2
                                    className={`h-5 w-5 shrink-0 ${profileComplete ? 'text-[#0ac282]' : 'text-[#fe9365]'}`}
                                />
                                <div>
                                    <div className="text-[13px] font-semibold">Biodata Siswa</div>
                                    <div className="text-[11px] text-[var(--text-muted)]">
                                        {profileComplete
                                            ? 'Sudah lengkap'
                                            : nisnRequired
                                              ? 'Belum lengkap (NISN/Asal Sekolah)'
                                              : 'Belum lengkap (Biodata/Asal Sekolah)'}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2.5 rounded-[4px] border border-[var(--border-default)] p-3.5">
                                <CheckCircle2
                                    className={`h-5 w-5 shrink-0 ${requiredDocsComplete ? 'text-[#0ac282]' : 'text-[#fe9365]'}`}
                                />
                                <div>
                                    <div className="text-[13px] font-semibold">Berkas Wajib</div>
                                    <div className="text-[11px] text-[var(--text-muted)]">
                                        {requiredDocsComplete ? 'Semua terunggah' : 'Masih ada berkas wajib kosong'}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {Object.values(submitForm.errors).length > 0 && (
                            <div className="mb-4 rounded-[4px] border-l-4 border-[#fe5d70] bg-[#fe5d70]/10 px-4 py-3 text-[13px] text-[#fe5d70]">
                                {String(Object.values(submitForm.errors)[0])}
                            </div>
                        )}

                        <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-4 text-[13px]">
                            <dl className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <dt className="text-[11px] text-[var(--text-muted)] uppercase">Nama Lengkap</dt>
                                    <dd className="m-0 font-semibold">{registration.full_name}</dd>
                                </div>
                                <div>
                                    <dt className="text-[11px] text-[var(--text-muted)] uppercase">NISN / WhatsApp</dt>
                                    <dd className="m-0 font-semibold">
                                        {registration.nisn || '—'} · {registration.phone_wa || '—'}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-[11px] text-[var(--text-muted)] uppercase">Asal Sekolah</dt>
                                    <dd className="m-0 font-semibold">{registration.previous_school_name || '—'}</dd>
                                </div>
                                <div>
                                    <dt className="text-[11px] text-[var(--text-muted)] uppercase">
                                        Biaya Pendaftaran
                                    </dt>
                                    <dd className="m-0 font-bold text-[#0ac282]">
                                        {requiresPayment && currentWave
                                            ? formatRupiah(currentWave.registration_fee)
                                            : 'Gratis — Tanpa Tagihan'}
                                    </dd>
                                </div>
                            </dl>
                        </div>

                        {canSubmitFinal && formConfig?.declaration_text && (
                            <div className="mt-4 rounded-[4px] border border-[#01a9ac]/35 bg-[#01a9ac]/5 p-3.5 text-[12.5px] leading-relaxed text-[var(--text-primary)]">
                                <span className="font-bold text-[#01a9ac]">Pernyataan Keabsahan Data: </span>
                                {formConfig.declaration_text}
                            </div>
                        )}

                        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
                            <button
                                type="button"
                                onClick={() => setActiveStep(3)}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold hover:border-[#01a9ac]"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                <span>Periksa Berkas</span>
                            </button>

                            {canSubmitFinal ? (
                                <button
                                    type="button"
                                    disabled={submitForm.processing || !profileComplete || !requiredDocsComplete}
                                    onClick={handleFinalSubmit}
                                    className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#0ac282] px-6 py-2.5 text-[13px] font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <Send className="h-4 w-4" />
                                    <span>
                                        {submitForm.processing
                                            ? 'Mengirim Pendaftaran...'
                                            : requiresPayment
                                              ? 'Kirim & Terbitkan Tagihan Pembayaran'
                                              : 'Kirim Pendaftaran Sekarang (Gratis)'}
                                    </span>
                                </button>
                            ) : requiresPayment && registration.status === 'pending_payment' ? (
                                <button
                                    type="button"
                                    onClick={() => setActiveStep(5)}
                                    className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#fe9365] px-5 py-2.5 text-[13px] font-semibold text-white hover:opacity-90"
                                >
                                    <CreditCard className="h-4 w-4" />
                                    <span>Lanjut ke Pembayaran</span>
                                    <ArrowRight className="h-4 w-4" />
                                </button>
                            ) : announcementEnabled ? (
                                <Link
                                    href={`/cek-status?q=${encodeURIComponent(registration.registration_number ?? '')}`}
                                    className="inline-flex items-center gap-2 rounded-[2px] bg-[#01a9ac] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                                >
                                    <span>Pantau Status di Portal Publik</span>
                                </Link>
                            ) : (
                                <Link
                                    href="/"
                                    className="inline-flex items-center gap-2 rounded-[2px] bg-[#01a9ac] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                                >
                                    <Home className="h-4 w-4" />
                                    <span>Kembali ke Beranda Sekolah</span>
                                </Link>
                            )}
                        </div>
                    </section>
                )}

                {/* STEP 5: Pembayaran Opsional (Hanya tampil jika requiresPayment === true) */}
                {activeStep === 5 && registration && requiresPayment && (
                    <section
                        className="rounded-[5px] bg-[var(--surface-card)] p-6 print:hidden"
                        style={{ boxShadow: 'var(--shadow-card)' }}
                    >
                        <h2 className="mt-0 mb-1 text-[16px] font-semibold text-[var(--text-heading)]">
                            Langkah 5: Pembayaran Biaya Pendaftaran & Bukti Transfer
                        </h2>
                        <p className="mt-0 mb-5 text-[13px] text-[var(--text-muted)]">
                            Lakukan transfer sesuai nominal tagihan lalu unggah foto/PDF bukti pembayaran untuk
                            diverifikasi panitia keuangan.
                        </p>

                        {invoice ? (
                            <div className="mb-6 rounded-[4px] border border-[#01a9ac]/35 bg-[var(--surface-canvas)] p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <div className="text-[11px] text-[var(--text-muted)] uppercase">
                                            Nomor Tagihan
                                        </div>
                                        <div className="font-mono text-[15px] font-bold text-[#01a9ac]">
                                            {invoice.invoice_number}
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-[11px] text-[var(--text-muted)] uppercase">Nominal</div>
                                        <div className="text-[18px] font-bold text-[var(--text-heading)]">
                                            {formatRupiah(invoice.amount)}
                                        </div>
                                    </div>
                                </div>
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-3 text-[12px]">
                                    <span>
                                        Status Tagihan:{' '}
                                        <strong className="uppercase text-[#fe9365]">{invoice.status}</strong>
                                    </span>
                                    {invoice.expires_at && (
                                        <span className="text-[var(--text-muted)]">
                                            Batas waktu: {invoice.expires_at}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="mb-5 rounded-[4px] border-l-4 border-[#fe9365] bg-[#fe9365]/10 p-4 text-[13px]">
                                Tagihan otomatis diterbitkan saat Anda mengirim formulir di Langkah 4, atau langsung
                                saat Anda mengunggah bukti transfer di bawah ini.
                            </div>
                        )}

                        {invoice?.status !== 'paid' && (
                            <form onSubmit={submitPaymentProof} noValidate className="space-y-4">
                                <div>
                                    <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]">
                                        File Bukti Transfer (JPG / PNG / PDF, maks. 5 MB) *
                                    </label>
                                    <input
                                        type="file"
                                        required
                                        accept=".jpg,.jpeg,.png,.pdf"
                                        onChange={(e) => paymentForm.setData('proof', e.target.files?.[0] ?? null)}
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                    />
                                    {paymentForm.errors.proof && (
                                        <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                            {paymentForm.errors.proof}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]">
                                        Nomor Referensi / Catatan Pengirim (Opsional)
                                    </label>
                                    <input
                                        type="text"
                                        value={paymentForm.data.external_reference}
                                        onChange={(e) => paymentForm.setData('external_reference', e.target.value)}
                                        placeholder="Contoh: Transfer BRI a.n. Budi Santoso"
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={paymentForm.processing || !paymentForm.data.proof}
                                    className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                                >
                                    <Upload className="h-4 w-4" />
                                    <span>
                                        {paymentForm.processing ? 'Mengunggah Bukti...' : 'Unggah Bukti Pembayaran'}
                                    </span>
                                </button>
                            </form>
                        )}

                        {payments.length > 0 && (
                            <div className="mt-6 border-t border-[var(--border-default)] pt-4">
                                <h3 className="mt-0 mb-3 text-[14px] font-semibold text-[var(--text-heading)]">
                                    Riwayat Konfirmasi Pembayaran
                                </h3>
                                <div className="space-y-2 text-[12px]">
                                    {payments.map((pay) => (
                                        <div
                                            key={pay.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--border-default)] px-3.5 py-2.5"
                                        >
                                            <div>
                                                <div className="font-semibold">
                                                    {formatRupiah(pay.amount_paid)}{' '}
                                                    {pay.external_reference ? `· ${pay.external_reference}` : ''}
                                                </div>
                                                <div className="text-[var(--text-muted)]">
                                                    Dikirim: {formatDateTime(pay.created_at)}
                                                </div>
                                            </div>
                                            <span
                                                className={`rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold text-white ${
                                                    pay.verified_at
                                                        ? 'bg-[#0ac282]'
                                                        : pay.rejection_reason
                                                          ? 'bg-[#fe5d70]'
                                                          : 'bg-[#fe9365]'
                                                }`}
                                            >
                                                {pay.verified_at
                                                    ? 'Terverifikasi'
                                                    : pay.rejection_reason
                                                      ? 'Ditolak'
                                                      : 'Menunggu Verifikasi'}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>
                )}
            </main>

            <footer className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] px-4 py-5 text-[12px] text-[var(--text-muted)] sm:px-6 print:hidden">
                <span>
                    {schoolDetail.school_name} {activeYear ? `· Tahun Ajaran ${activeYear.name}` : ''}
                </span>
                <span>{school.app_name || `Portal SPMB ${schoolDetail.school_level}`}</span>
            </footer>
        </div>
    );
}
