import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Building2,
    CheckCircle2,
    Clock,
    CreditCard,
    Eye,
    EyeOff,
    GitBranch,
    GraduationCap,
    Image as ImageIcon,
    KeyRound,
    Lock,
    MessageSquare,
    Palette,
    Save,
    Send,
    Settings,
    Sparkles,
    Trash2,
    Upload,
    Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { NumericInput } from '../../../components/ui/NumericInput';
import { ToggleRow, ToggleSwitch } from '../../../components/ui/ToggleSwitch';
import { readUrlEnumParam, useLastViewQuerySync } from '../../../hooks/useLastViewQuery';
import {
    DATE_FORMAT_OPTIONS,
    LOCALE_OPTIONS,
    TIMEZONE_OPTIONS,
    formatDateFullValue,
    formatDateTimeValue,
    useDateFormat,
} from '../../../lib/datetime';

import type { AdmissionWorkflowConfig, SharedProps } from '../../../types/spmb';

interface NewApplicantWaConfigData {
    enabled: boolean;
    notify_on_register: boolean;
    notify_on_submit: boolean;
    notify_on_manual_create: boolean;
    recipient_phones: string[];
    send_to_group: boolean;
    group_ids: string[];
}

interface SchoolSettingsData {
    id: number;
    app_name: string;
    school_name: string;
    npsn: string | null;
    school_level: string;
    address: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
    regional_locale: string;
    timezone: string;
    date_format: string;
    use_24_hour_clock: boolean;
    default_theme_mode: string;
    enforce_global_theme: boolean;
    payment_module_enabled: boolean;
    openwa_enabled: boolean;
    admin_wa_otp_enabled: boolean;
    admin_wa_password_reset_enabled: boolean;
    openwa_base_url: string | null;
    openwa_endpoint_send_text: string;
    openwa_auth_mode: string;
    openwa_session_name: string | null;
    openwa_timeout_seconds: number;
    new_applicant_wa_config_json: NewApplicantWaConfigData | null;
    admission_config_json?: AdmissionWorkflowConfig | null;
}

interface OpenWaKeyStatus {
    configured: boolean;
    hasDbKey: boolean;
    source: 'database' | 'env' | 'none';
}

interface NotificationTemplateItem {
    id: number;
    code: string;
    name: string;
    body_template: string;
    is_active: boolean;
}

interface NotificationLogItem {
    id: number;
    template_code: string | null;
    recipient_phone: string;
    recipient_name: string | null;
    endpoint_url: string | null;
    status: string;
    http_status: number | null;
    error_message: string | null;
    created_at: string;
}

type TabKey = 'school' | 'workflow' | 'regional' | 'theme' | 'payment' | 'openwa';

async function rasterToPdfJpegBlob(file: File): Promise<File | null> {
    if (file.type === 'image/jpeg') return null;
    try {
        const bitmap = await createImageBitmap(file);
        const maxSide = 360;
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
        if (!blob) return null;
        return new File([blob], 'school-logo-pdf.jpg', { type: 'image/jpeg' });
    } catch {
        return null;
    }
}

export default function SettingsEdit({
    settings,
    announcementFeatureEnabled = false,
    schoolLogoUrl = null,
    appLogoUrl = null,
    openwaKeyStatus = { configured: false, hasDbKey: false, source: 'none' },
    notificationTemplates = [],
    notificationLogs = [],
}: {
    settings: SchoolSettingsData;
    announcementFeatureEnabled?: boolean;
    schoolLogoUrl?: string | null;
    appLogoUrl?: string | null;
    openwaKeyStatus?: OpenWaKeyStatus;
    notificationTemplates?: NotificationTemplateItem[];
    notificationLogs?: NotificationLogItem[];
}) {
    const page = usePage<SharedProps>();
    const confirm = useConfirm();
    const { formatDateTime } = useDateFormat();
    const SETTINGS_TABS: readonly TabKey[] = ['school', 'workflow', 'regional', 'theme', 'payment', 'openwa'];
    const [activeTab, setActiveTab] = useState<TabKey>(() => readUrlEnumParam<TabKey>('tab', SETTINGS_TABS, 'school'));

    useEffect(() => {
        const nextTab = readUrlEnumParam<TabKey>(
            'tab',
            ['school', 'workflow', 'regional', 'theme', 'payment', 'openwa'],
            'school',
        );
        setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    }, [page.url]);

    useLastViewQuerySync({ tab: activeTab === 'school' ? null : activeTab });
    const [showApiKey, setShowApiKey] = useState(false);
    const [uploadingLogoKind, setUploadingLogoKind] = useState<'school_logo' | 'app_logo' | null>(null);
    const [templateDrafts, setTemplateDrafts] = useState<Record<number, { body_template: string; is_active: boolean }>>(
        () => {
            const init: Record<number, { body_template: string; is_active: boolean }> = {};
            for (const tpl of notificationTemplates) {
                init[tpl.id] = { body_template: tpl.body_template, is_active: tpl.is_active };
            }
            return init;
        },
    );

    const testWaForm = useForm({
        phone: settings.phone ?? '',
        message: `Tes koneksi OpenWA dari Portal SPMB ${settings.school_name}.`,
    });

    function handleTestOpenWa(event: FormEvent) {
        event.preventDefault();
        testWaForm.post('/admin/settings/openwa-test', { preserveScroll: true });
    }

    function handleSaveTemplate(tplId: number) {
        const draft = templateDrafts[tplId];
        if (!draft) return;
        router.put(`/admin/settings/openwa-templates/${tplId}`, draft, { preserveScroll: true });
    }

    const notifyCfg = settings.new_applicant_wa_config_json;
    const admissionCfg = settings.admission_config_json;
    const form = useForm({
        app_name: settings.app_name || 'Portal SPMB',
        school_name: settings.school_name,
        npsn: settings.npsn ?? '',
        school_level: settings.school_level,
        address: settings.address ?? '',
        phone: settings.phone ?? '',
        email: settings.email ?? '',
        website: settings.website ?? '',
        regional_locale: settings.regional_locale || 'id-ID',
        timezone: settings.timezone || 'Asia/Jakarta',
        date_format: settings.date_format || 'dd/MM/yyyy',
        use_24_hour_clock: settings.use_24_hour_clock ?? true,
        default_theme_mode: settings.default_theme_mode,
        enforce_global_theme: settings.enforce_global_theme,
        payment_module_enabled: settings.payment_module_enabled,
        openwa_enabled: settings.openwa_enabled,
        admin_wa_otp_enabled: settings.admin_wa_otp_enabled ?? false,
        admin_wa_password_reset_enabled: settings.admin_wa_password_reset_enabled ?? false,
        openwa_base_url: settings.openwa_base_url ?? '',
        openwa_endpoint_send_text: settings.openwa_endpoint_send_text,
        openwa_api_key: '',
        clear_openwa_api_key: false,
        openwa_auth_mode: settings.openwa_auth_mode || 'both',
        openwa_session_name: settings.openwa_session_name ?? '',
        openwa_timeout_seconds: settings.openwa_timeout_seconds || 15,
        notify_new_applicant_enabled: notifyCfg?.enabled ?? false,
        notify_on_register: notifyCfg?.notify_on_register ?? true,
        notify_on_submit: notifyCfg?.notify_on_submit ?? true,
        notify_on_manual_create: notifyCfg?.notify_on_manual_create ?? false,
        notify_recipient_phones_text: (notifyCfg?.recipient_phones ?? []).join('\n'),
        notify_send_to_group: notifyCfg?.send_to_group ?? false,
        notify_group_ids_text: (notifyCfg?.group_ids ?? []).join('\n'),
        admission_flow_mode: (admissionCfg?.flow_mode ?? 'direct_accept') as
            | 'direct_accept'
            | 'auto_accept'
            | 'selection_ranking',
        selection_module_enabled: admissionCfg?.selection_module_enabled ?? false,
        announcement_feature_enabled: announcementFeatureEnabled,
        reregistration_module_enabled: admissionCfg?.reregistration_module_enabled ?? true,
        strict_quota_enforcement: admissionCfg?.strict_quota_enforcement ?? false,
        major_selection_enabled: admissionCfg?.major_selection_enabled ?? true,
        allow_accept_from_draft: admissionCfg?.allow_accept_from_draft ?? true,
    });

    function applyWorkflowPreset(mode: 'direct_accept' | 'auto_accept' | 'selection_ranking') {
        if (mode === 'direct_accept') {
            form.setData((prev) => ({
                ...prev,
                admission_flow_mode: 'direct_accept',
                selection_module_enabled: false,
                announcement_feature_enabled: false,
                strict_quota_enforcement: false,
            }));
        } else if (mode === 'auto_accept') {
            form.setData((prev) => ({
                ...prev,
                admission_flow_mode: 'auto_accept',
                selection_module_enabled: false,
                announcement_feature_enabled: false,
            }));
        } else {
            form.setData((prev) => ({
                ...prev,
                admission_flow_mode: 'selection_ranking',
                selection_module_enabled: true,
                announcement_feature_enabled: true,
            }));
        }
    }

    const parsedRecipientCount = form.data.notify_recipient_phones_text
        .split(/[\n\r,;]+/)
        .map((s) => s.trim())
        .filter(Boolean).length;
    const parsedGroupCount = form.data.notify_group_ids_text
        .split(/[\n\r,;]+/)
        .map((s) => s.trim())
        .filter(Boolean).length;

    async function handleLogoUpload(kind: 'school_logo' | 'app_logo', event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) return;
        setUploadingLogoKind(kind);
        const pdfJpeg = kind === 'school_logo' ? await rasterToPdfJpegBlob(file) : null;
        router.post('/admin/settings/logos', pdfJpeg ? { kind, file, pdf_jpeg: pdfJpeg } : { kind, file }, {
            forceFormData: true,
            preserveScroll: true,
            onFinish: () => {
                setUploadingLogoKind(null);
                event.target.value = '';
            },
        });
    }

    async function handleDeleteLogo(kind: 'school_logo' | 'app_logo') {
        const label = kind === 'school_logo' ? 'Logo Sekolah' : 'Logo Aplikasi SPMB';
        const ok = await confirm({
            title: `Hapus ${label}`,
            message: `Hapus ${label} saat ini dan kembalikan ke ikon standar?`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/settings/logos/${kind}`, { preserveScroll: true });
    }

    const previewRegionalConfig = {
        locale: form.data.regional_locale,
        timezone: form.data.timezone,
        dateFormat: form.data.date_format,
        use24HourClock: form.data.use_24_hour_clock,
    };
    const sampleTimestamp = new Date().toISOString();

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        form.put('/admin/settings', {
            preserveScroll: true,
            onSuccess: () => {
                form.setData('openwa_api_key', '');
                form.setData('clear_openwa_api_key', false);
            },
        });
    }

    const tabs: { key: TabKey; label: string; icon: typeof Building2 }[] = [
        { key: 'school', label: 'Identitas & Logo', icon: Building2 },
        { key: 'workflow', label: 'Alur Penerimaan', icon: GitBranch },
        { key: 'regional', label: 'Regional & Waktu', icon: Clock },
        { key: 'theme', label: 'Tampilan & Tema', icon: Palette },
        { key: 'payment', label: 'Biaya Pendaftaran', icon: CreditCard },
        { key: 'openwa', label: 'WhatsApp (OpenWA)', icon: MessageSquare },
    ];

    return (
        <>
            <Head title="Pengaturan" />
            <PageHeader
                title="Pengaturan"
                description="Konfigurasi identitas, logo sekolah & aplikasi, format tanggal/zona waktu, tema, biaya pendaftaran, dan OpenWA"
                icon={<Settings className="h-6 w-6" />}
                iconBgClass="bg-[#fe9365]"
                breadcrumbs={[{ label: 'Pengaturan & Akses' }, { label: 'Pengaturan' }]}
            />

            <AdmintyCard collapsible={false}>
                {/* Adminty Material Tabs (.md-tabs with 3px #01a9ac active bar) */}
                <div className="mb-4 flex overflow-x-auto border-b border-[var(--border-default)]">
                    {tabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-semibold transition-colors ${
                                    active
                                        ? 'text-[#01a9ac]'
                                        : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                                }`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                <span>{tab.label}</span>
                                {active && <span className="absolute right-0 bottom-0 left-0 h-[3px] bg-[#01a9ac]" />}
                            </button>
                        );
                    })}
                </div>

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    {activeTab === 'school' && (
                        <div className="space-y-4">
                            {/* Logo Upload Cards (compact side-by-side) */}
                            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                                <div className="flex items-center gap-3.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[4px] border border-[var(--border-default)] bg-white p-1">
                                        {schoolLogoUrl ? (
                                            <img
                                                src={schoolLogoUrl}
                                                alt="Logo Sekolah"
                                                className="h-full w-full object-contain"
                                            />
                                        ) : (
                                            <ImageIcon className="h-6 w-6 text-[#b5bec8]" />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-2">
                                        <div>
                                            <h3 className="m-0 text-[13px] font-bold text-[var(--text-heading)]">
                                                Logo Sekolah
                                            </h3>
                                            <p className="m-0 text-[11px] leading-snug text-[var(--text-muted)]">
                                                Portal publik, Masuk/Daftar & Kop PDF · PNG/JPG/WEBP maks 2 MB
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <label className="inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 text-[11.5px] font-semibold text-white hover:bg-[#018e91]">
                                                <Upload className="h-3.5 w-3.5" />
                                                <span>
                                                    {uploadingLogoKind === 'school_logo'
                                                        ? 'Mengunggah...'
                                                        : 'Unggah Logo'}
                                                </span>
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp"
                                                    className="hidden"
                                                    disabled={uploadingLogoKind !== null}
                                                    onChange={(e) => void handleLogoUpload('school_logo', e)}
                                                />
                                            </label>
                                            {schoolLogoUrl && (
                                                <button
                                                    type="button"
                                                    onClick={() => void handleDeleteLogo('school_logo')}
                                                    className="inline-flex h-[30px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe5d70] px-2.5 text-[11.5px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                    <span>Hapus</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[4px] border border-[var(--border-default)] bg-[#404E67] p-1">
                                        {appLogoUrl ? (
                                            <img
                                                src={appLogoUrl}
                                                alt="Logo Aplikasi SPMB"
                                                className="h-full w-full object-contain"
                                            />
                                        ) : (
                                            <ImageIcon className="h-6 w-6 text-white/60" />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-2">
                                        <div>
                                            <h3 className="m-0 text-[13px] font-bold text-[var(--text-heading)]">
                                                Logo Aplikasi SPMB
                                            </h3>
                                            <p className="m-0 text-[11px] leading-snug text-[var(--text-muted)]">
                                                Sidebar admin, Portal pendaftar & Favicon · PNG/JPG/WEBP maks 2 MB
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <label className="inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 text-[11.5px] font-semibold text-white hover:opacity-90">
                                                <Upload className="h-3.5 w-3.5" />
                                                <span>
                                                    {uploadingLogoKind === 'app_logo' ? 'Mengunggah...' : 'Unggah Logo'}
                                                </span>
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp"
                                                    className="hidden"
                                                    disabled={uploadingLogoKind !== null}
                                                    onChange={(e) => void handleLogoUpload('app_logo', e)}
                                                />
                                            </label>
                                            {appLogoUrl && (
                                                <button
                                                    type="button"
                                                    onClick={() => void handleDeleteLogo('app_logo')}
                                                    className="inline-flex h-[30px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe5d70] px-2.5 text-[11.5px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                    <span>Hapus</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Dense Identity Grid */}
                            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-12">
                                <div className="lg:col-span-4">
                                    <label className="mb-1 block text-[12.5px] font-semibold">Nama Aplikasi SPMB</label>
                                    <input
                                        type="text"
                                        required
                                        value={form.data.app_name}
                                        onChange={(e) => form.setData('app_name', e.target.value)}
                                        placeholder="Portal SPMB"
                                        className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>

                                <div className="lg:col-span-5">
                                    <label className="mb-1 block text-[12.5px] font-semibold">Nama Sekolah</label>
                                    <input
                                        type="text"
                                        required
                                        value={form.data.school_name}
                                        onChange={(e) => form.setData('school_name', e.target.value)}
                                        className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                    {form.errors.school_name && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">
                                            {form.errors.school_name}
                                        </p>
                                    )}
                                </div>

                                <div className="lg:col-span-3">
                                    <label className="mb-1 block text-[12.5px] font-semibold">Jenjang</label>
                                    <CustomSelect
                                        value={form.data.school_level}
                                        onChange={(val) => form.setData('school_level', val)}
                                        options={[
                                            { value: 'SD', label: 'SD' },
                                            { value: 'MI', label: 'MI' },
                                            { value: 'SMP', label: 'SMP' },
                                            { value: 'MTs', label: 'MTs' },
                                            { value: 'SMA', label: 'SMA' },
                                            { value: 'MA', label: 'MA' },
                                            { value: 'SMK', label: 'SMK' },
                                            { value: 'Pesantren', label: 'Pesantren / Pondok' },
                                            { value: 'PKBM', label: 'PKBM / Kesetaraan' },
                                            { value: 'Umum', label: 'Umum / Lembaga' },
                                        ]}
                                    />
                                </div>

                                <div className="lg:col-span-3">
                                    <label className="mb-1 block text-[12.5px] font-semibold">NPSN</label>
                                    <NumericInput
                                        exactLength={8}
                                        showCounter
                                        value={form.data.npsn}
                                        onChange={(digits) => form.setData('npsn', digits)}
                                        placeholder="8 digit NPSN"
                                        className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                    {form.errors.npsn && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">{form.errors.npsn}</p>
                                    )}
                                </div>

                                <div className="lg:col-span-3">
                                    <label className="mb-1 block text-[12.5px] font-semibold">Telepon / WhatsApp</label>
                                    <NumericInput
                                        maxLength={15}
                                        value={form.data.phone}
                                        onChange={(digits) => form.setData('phone', digits)}
                                        placeholder="0812xxxxxxxx"
                                        className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                    {form.errors.phone && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">{form.errors.phone}</p>
                                    )}
                                </div>

                                <div className="lg:col-span-3">
                                    <label className="mb-1 block text-[12.5px] font-semibold">Email Sekolah</label>
                                    <input
                                        type="email"
                                        value={form.data.email}
                                        onChange={(e) => form.setData('email', e.target.value)}
                                        placeholder="admin@sekolah.sch.id"
                                        className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                    {form.errors.email && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">{form.errors.email}</p>
                                    )}
                                </div>

                                <div className="lg:col-span-3">
                                    <label className="mb-1 block text-[12.5px] font-semibold">Website Sekolah</label>
                                    <input
                                        type="text"
                                        value={form.data.website}
                                        onChange={(e) => form.setData('website', e.target.value)}
                                        placeholder="https://sekolah.sch.id"
                                        className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>

                                <div className="md:col-span-2 lg:col-span-12">
                                    <label className="mb-1 block text-[12.5px] font-semibold">Alamat Lengkap</label>
                                    <textarea
                                        rows={2}
                                        value={form.data.address}
                                        onChange={(e) => form.setData('address', e.target.value)}
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'workflow' && (
                        <div className="space-y-4">
                            {/* 3 Preset Mode Cards */}
                            <div>
                                <h3 className="m-0 mb-2 text-[13px] font-bold text-[var(--text-heading)]">
                                    Pilih Gaya Alur Penerimaan Sekolah
                                </h3>
                                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                                    {[
                                        {
                                            mode: 'direct_accept' as const,
                                            title: 'Terima Langsung Panitia',
                                            badge: 'Ringkas & Fleksibel',
                                            icon: CheckCircle2,
                                            accent: '#01a9ac',
                                            desc: 'Tanpa seleksi/perangkingan. Panitia cukup tinjau pendaftar lalu klik Terima (satuan, ceklis massal, atau saat input manual).',
                                        },
                                        {
                                            mode: 'auto_accept' as const,
                                            title: 'Otomatis Diterima',
                                            badge: 'Paling Cepat',
                                            icon: Sparkles,
                                            accent: '#0ac282',
                                            desc: 'Begitu calon murid mengirim formulir (dan melunasi biaya bila berbayar), langsung otomatis tercatat di Murid Diterima.',
                                        },
                                        {
                                            mode: 'selection_ranking' as const,
                                            title: 'Seleksi & Perangkingan',
                                            badge: 'Kompetitif',
                                            icon: GraduationCap,
                                            accent: '#fe9365',
                                            desc: 'Aktifkan komponen penilaian, bobot jalur, simulasi perangkingan, dan matriks kuota untuk sekolah bersyarat seleksi.',
                                        },
                                    ].map((preset) => {
                                        const Icon = preset.icon;
                                        const active = form.data.admission_flow_mode === preset.mode;
                                        return (
                                            <button
                                                key={preset.mode}
                                                type="button"
                                                onClick={() => applyWorkflowPreset(preset.mode)}
                                                className={`flex cursor-pointer flex-col items-start rounded-[4px] border p-3.5 text-left transition-all ${
                                                    active
                                                        ? 'border-[#01a9ac] bg-[#01a9ac]/8 ring-1 ring-[#01a9ac]'
                                                        : 'border-[var(--border-default)] bg-[var(--surface-canvas)] hover:border-[#01a9ac]/60'
                                                }`}
                                            >
                                                <div className="mb-2 flex w-full items-center justify-between gap-2">
                                                    <span
                                                        className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-white"
                                                        style={{ backgroundColor: preset.accent }}
                                                    >
                                                        <Icon className="h-4 w-4" />
                                                    </span>
                                                    <span
                                                        className={`rounded-[2px] px-2 py-0.5 text-[10.5px] font-bold ${
                                                            active
                                                                ? 'bg-[#01a9ac] text-white'
                                                                : 'bg-[var(--surface-card)] text-[var(--text-muted)]'
                                                        }`}
                                                    >
                                                        {active ? 'Aktif' : preset.badge}
                                                    </span>
                                                </div>
                                                <div className="text-[13px] font-bold text-[var(--text-heading)]">
                                                    {preset.title}
                                                </div>
                                                <p className="mt-1 mb-0 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                                                    {preset.desc}
                                                </p>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Independent Modular Switches */}
                            <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-2">
                                    <div>
                                        <h3 className="m-0 text-[13px] font-bold text-[var(--text-heading)]">
                                            Saklar Modul & Aturan (Bebas Nyala / Mati Mandiri)
                                        </h3>
                                        <p className="m-0 text-[11.5px] text-[var(--text-muted)]">
                                            Menu dan langkah yang dimatikan otomatis tersembunyi agar tampilan bersih.
                                        </p>
                                    </div>
                                    <Link
                                        href="/admin/form-fields"
                                        className="text-[12px] font-semibold text-[#01a9ac] hover:underline"
                                    >
                                        Atur Wajib/Opsional NISN & Kolom Formulir →
                                    </Link>
                                </div>

                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <ToggleRow
                                        size="sm"
                                        checked={form.data.selection_module_enabled}
                                        onChange={(val) => form.setData('selection_module_enabled', val)}
                                        variant="primary"
                                        label="Modul Seleksi & Perangkingan"
                                        description="Tampilkan menu Seleksi & Perangkingan, Matriks Kuota, input nilai, dan kolom skor."
                                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3"
                                    />
                                    <ToggleRow
                                        size="sm"
                                        checked={form.data.announcement_feature_enabled}
                                        onChange={(val) => form.setData('announcement_feature_enabled', val)}
                                        variant="primary"
                                        label="Layanan Cek Status & Pengumuman Publik"
                                        description="Tampilkan pencarian status cepat di beranda portal, menu Cek Pengumuman, dan halaman /cek-status."
                                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3"
                                    />
                                    <ToggleRow
                                        size="sm"
                                        checked={form.data.reregistration_module_enabled}
                                        onChange={(val) => form.setData('reregistration_module_enabled', val)}
                                        variant="success"
                                        label="Modul Daftar Ulang"
                                        description="Tampilkan menu Daftar Ulang serta tombol konfirmasi daftar ulang di portal murid."
                                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3"
                                    />
                                    <ToggleRow
                                        size="sm"
                                        checked={form.data.major_selection_enabled}
                                        onChange={(val) => form.setData('major_selection_enabled', val)}
                                        variant="primary"
                                        label="Pilihan Jurusan / Peminatan"
                                        description="Matikan untuk sekolah tanpa penjurusan (SD, MI, SMP, MTs, Pesantren umum)."
                                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3"
                                    />
                                    <ToggleRow
                                        size="sm"
                                        checked={form.data.strict_quota_enforcement}
                                        onChange={(val) => form.setData('strict_quota_enforcement', val)}
                                        variant="primary"
                                        label="Pembatasan Kuota Ketat"
                                        description="Jika nonaktif, kuota jurusan hanya tampil sebagai info tanpa memblokir penerimaan."
                                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3"
                                    />
                                    <ToggleRow
                                        size="sm"
                                        checked={form.data.allow_accept_from_draft}
                                        onChange={(val) => form.setData('allow_accept_from_draft', val)}
                                        variant="success"
                                        label="Izinkan Terima dari Status Draft"
                                        description="Panitia dapat langsung menerima pendaftar yang belum menekan kirim akhir (nomor daftar otomatis terbit)."
                                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'regional' && (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:col-span-7">
                                <div>
                                    <label className="mb-1 block text-[12.5px] font-semibold">
                                        Bahasa & Regional Tanggal
                                    </label>
                                    <CustomSelect
                                        value={form.data.regional_locale}
                                        onChange={(val) => {
                                            form.setData('regional_locale', val);
                                            if (val === 'id-ID' || val === 'en-GB') {
                                                form.setData('date_format', 'dd/MM/yyyy');
                                            } else if (val === 'en-US') {
                                                form.setData('date_format', 'MM/dd/yyyy');
                                            }
                                        }}
                                        options={LOCALE_OPTIONS}
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12.5px] font-semibold">Zona Waktu</label>
                                    <CustomSelect
                                        value={form.data.timezone}
                                        onChange={(val) => form.setData('timezone', val)}
                                        options={TIMEZONE_OPTIONS}
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12.5px] font-semibold">
                                        Format Tanggal Singkat
                                    </label>
                                    <CustomSelect
                                        value={form.data.date_format}
                                        onChange={(val) => form.setData('date_format', val)}
                                        options={DATE_FORMAT_OPTIONS}
                                    />
                                </div>

                                <div className="flex items-end">
                                    <ToggleRow
                                        checked={form.data.use_24_hour_clock}
                                        onChange={(val) => form.setData('use_24_hour_clock', val)}
                                        label={
                                            <span className="text-[12.5px] font-semibold">
                                                Format Jam 24 Jam (HH:mm)
                                            </span>
                                        }
                                        className="min-h-[38px] w-full rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3.5 py-2"
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col gap-3 lg:col-span-5">
                                <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                                    <div className="mb-2 text-[11px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
                                        Pratinjau Format Langsung
                                    </div>
                                    <div className="grid grid-cols-1 gap-2.5 text-[12.5px] sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                                        <div className="rounded-[3px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2">
                                            <div className="text-[10.5px] text-[var(--text-muted)]">
                                                Tanggal Lengkap
                                            </div>
                                            <div className="font-bold text-[var(--text-heading)]">
                                                {formatDateFullValue(sampleTimestamp, previewRegionalConfig)}
                                            </div>
                                        </div>
                                        <div className="rounded-[3px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2">
                                            <div className="text-[10.5px] text-[var(--text-muted)]">
                                                Tanggal & Waktu
                                            </div>
                                            <div className="font-bold text-[#01a9ac]">
                                                {formatDateTimeValue(sampleTimestamp, previewRegionalConfig)}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="rounded-[4px] border-l-4 border-[#01a9ac] bg-[#01a9ac]/10 px-3.5 py-2.5 text-[12px] leading-relaxed">
                                    <strong className="text-[#01a9ac]">Berlaku Otomatis:</strong> Seluruh tampilan web,
                                    kalender, dokumen PDF (Kartu/SKL/Rekap), dan ekspor Excel mengikuti format ini.
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'theme' && (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                            <div className="space-y-3.5 lg:col-span-7">
                                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                    <div>
                                        <label className="mb-1 block text-[12.5px] font-semibold">
                                            Tema Standar Aplikasi
                                        </label>
                                        <CustomSelect
                                            value={form.data.default_theme_mode}
                                            onChange={(val) => form.setData('default_theme_mode', val)}
                                            options={[
                                                { value: 'light', label: 'Mode Terang' },
                                                { value: 'dark', label: 'Mode Gelap' },
                                                { value: 'system', label: 'Ikuti Perangkat' },
                                            ]}
                                        />
                                    </div>
                                    <div className="flex items-end">
                                        <div className="flex h-[38px] w-full items-center justify-between rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3 text-[12px]">
                                            <span className="text-[var(--text-muted)]">Status Tema:</span>
                                            <span
                                                className={`rounded-[2px] px-2 py-0.5 text-[11px] font-semibold text-white ${
                                                    form.data.enforce_global_theme ? 'bg-[#fe9365]' : 'bg-[#01a9ac]'
                                                }`}
                                            >
                                                {form.data.enforce_global_theme ? 'Terkunci Global' : 'Mandiri'}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <ToggleRow
                                    checked={form.data.enforce_global_theme}
                                    onChange={(val) => form.setData('enforce_global_theme', val)}
                                    label="Tetapkan Tema Standar untuk Semua Pengguna"
                                    description="Seluruh perangkat menggunakan tema standar di atas tanpa mengikuti setelan tema masing-masing."
                                    className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5"
                                />
                            </div>

                            <div className="lg:col-span-5">
                                <div className="h-full rounded-[4px] border-l-4 border-[#01a9ac] bg-[#01a9ac]/10 p-3.5 text-[12.5px] leading-relaxed">
                                    <strong className="flex items-center gap-1.5 text-[#01a9ac]">
                                        <Lock className="h-4 w-4" />
                                        Kebijakan Tema Mandiri
                                    </strong>
                                    <p className="mt-1.5 mb-0 text-[var(--text-primary)]">
                                        Saat tidak dikunci, setiap panitia dan calon murid bebas memilih Mode Terang
                                        atau Gelap melalui tombol bilah atas maupun panel tampilan. Aktifkan penguncian
                                        hanya jika sekolah ingin menyeragamkan tampilan di seluruh perangkat.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'payment' && (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                            <div className="space-y-3 lg:col-span-7">
                                <ToggleRow
                                    checked={form.data.payment_module_enabled}
                                    onChange={(val) => form.setData('payment_module_enabled', val)}
                                    variant="success"
                                    label="Aktifkan Modul Pembayaran"
                                    description="Menampilkan menu Pembayaran di panel administrasi serta pengaturan biaya pada gelombang dan jalur."
                                    className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5"
                                />
                                <div className="flex items-center justify-between rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-2.5 text-[12.5px]">
                                    <span className="text-[var(--text-muted)]">Status Biaya Pendaftaran</span>
                                    <span
                                        className={`rounded-[2px] px-2.5 py-0.5 text-[11px] font-bold text-white ${
                                            form.data.payment_module_enabled ? 'bg-[#01a9ac]' : 'bg-[#0ac282]'
                                        }`}
                                    >
                                        {form.data.payment_module_enabled ? 'Berbayar / Fleksibel' : 'Gratis'}
                                    </span>
                                </div>
                            </div>

                            <div className="lg:col-span-5">
                                <div className="h-full rounded-[4px] border-l-4 border-[#0ac282] bg-[#0ac282]/10 p-3.5 text-[12.5px] leading-relaxed">
                                    <strong className="text-[#0ac282]">Mode Pendaftaran Gratis</strong>
                                    <p className="mt-1.5 mb-0">
                                        Saat modul nonaktif, calon murid langsung melewati tahap pembayaran tanpa
                                        tagihan. Aktifkan hanya apabila sekolah memungut biaya pendaftaran atau daftar
                                        ulang pada gelombang tertentu.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'openwa' && (
                        <div className="space-y-4">
                            {/* Top strip: Master OpenWA + Committee OTP toggles in 3 columns */}
                            <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                                <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 lg:divide-x lg:divide-[var(--border-default)]">
                                    <div className="lg:pr-3">
                                        <ToggleRow
                                            size="sm"
                                            checked={form.data.openwa_enabled}
                                            onChange={(val) => form.setData('openwa_enabled', val)}
                                            variant="success"
                                            label="Aktifkan OpenWA"
                                            description="Gateway WA jaringan lokal LAN atau domain publik."
                                        />
                                    </div>
                                    <div className="border-t border-[var(--border-default)] pt-3 lg:border-t-0 lg:px-3 lg:pt-0">
                                        <ToggleRow
                                            size="sm"
                                            checked={form.data.admin_wa_otp_enabled}
                                            onChange={(val) => form.setData('admin_wa_otp_enabled', val)}
                                            variant="primary"
                                            label="Login Panitia via OTP WA"
                                            description="Tab OTP 6 digit (5 menit) di halaman masuk panitia."
                                        />
                                    </div>
                                    <div className="border-t border-[var(--border-default)] pt-3 lg:border-t-0 lg:pt-0 lg:pl-3">
                                        <ToggleRow
                                            size="sm"
                                            checked={form.data.admin_wa_password_reset_enabled}
                                            onChange={(val) => form.setData('admin_wa_password_reset_enabled', val)}
                                            variant="primary"
                                            label="Lupa Sandi Panitia via OTP"
                                            description="Reset sandi mandiri; sesi lama otomatis dikeluarkan."
                                        />
                                    </div>
                                </div>
                                {(form.data.admin_wa_otp_enabled ||
                                    form.data.admin_wa_password_reset_enabled ||
                                    form.data.notify_new_applicant_enabled) &&
                                    !form.data.openwa_enabled && (
                                        <p className="mt-3 mb-0 rounded-[3px] border-l-3 border-[#fe9365] bg-[#fe9365]/10 px-3 py-1.5 text-[11.5px] text-[#b45309] dark:text-[#feb798]">
                                            Aktifkan saklar <strong>Aktifkan OpenWA</strong> agar pengiriman kode OTP
                                            dan notifikasi pendaftar baru berjalan otomatis.
                                        </p>
                                    )}
                            </div>

                            {/* Two-column balanced core settings: Server & API Key | New Applicant Alerts */}
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                                {/* Left: Connection & Encrypted API Key */}
                                <div className="space-y-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5 lg:col-span-6">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-2.5">
                                        <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--text-heading)]">
                                            <KeyRound className="h-4 w-4 text-[#01a9ac]" />
                                            <span>Koneksi Server & API Key</span>
                                        </div>
                                        <span
                                            className={`rounded-[2px] px-2 py-0.5 text-[10.5px] font-semibold text-white ${
                                                openwaKeyStatus.source === 'database'
                                                    ? 'bg-[#0ac282]'
                                                    : openwaKeyStatus.source === 'env'
                                                      ? 'bg-[#01a9ac]'
                                                      : 'bg-[#919aa3]'
                                            }`}
                                        >
                                            {openwaKeyStatus.source === 'database'
                                                ? 'Tersimpan Aman'
                                                : openwaKeyStatus.source === 'env'
                                                  ? 'Konfigurasi Server'
                                                  : 'Belum Diatur'}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                                        <div className="sm:col-span-8">
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                Base URL Server OpenWA
                                            </label>
                                            <input
                                                type="text"
                                                value={form.data.openwa_base_url}
                                                onChange={(e) => form.setData('openwa_base_url', e.target.value)}
                                                placeholder="http://192.168.1.50:8002"
                                                className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div className="sm:col-span-4">
                                            <label className="mb-1 block text-[12px] font-semibold">Endpoint</label>
                                            <input
                                                type="text"
                                                required
                                                value={form.data.openwa_endpoint_send_text}
                                                onChange={(e) =>
                                                    form.setData('openwa_endpoint_send_text', e.target.value)
                                                }
                                                placeholder="/sendText"
                                                className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="mb-1 block text-[12px] font-semibold">
                                            API Key / Token Autentikasi
                                        </label>
                                        <div className="relative">
                                            <input
                                                type={showApiKey ? 'text' : 'password'}
                                                value={form.data.openwa_api_key}
                                                onChange={(e) => form.setData('openwa_api_key', e.target.value)}
                                                placeholder={
                                                    openwaKeyStatus.hasDbKey
                                                        ? '•••••••••••• (kosongkan jika tidak diganti)'
                                                        : 'Masukkan API Key / Bearer Token OpenWA'
                                                }
                                                className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] pr-9 pl-3 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowApiKey((prev) => !prev)}
                                                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[var(--text-muted)] hover:text-[#01a9ac]"
                                                title={showApiKey ? 'Sembunyikan' : 'Tampilkan'}
                                            >
                                                {showApiKey ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                        {openwaKeyStatus.hasDbKey && (
                                            <div className="mt-2 flex items-center gap-2 text-[11.5px] text-[#fe5d70]">
                                                <ToggleSwitch
                                                    size="sm"
                                                    variant="danger"
                                                    checked={form.data.clear_openwa_api_key}
                                                    onChange={(val) => form.setData('clear_openwa_api_key', val)}
                                                    ariaLabel="Hapus API Key tersimpan di database"
                                                />
                                                <span
                                                    className="cursor-pointer select-none"
                                                    onClick={() =>
                                                        form.setData(
                                                            'clear_openwa_api_key',
                                                            !form.data.clear_openwa_api_key,
                                                        )
                                                    }
                                                >
                                                    Hapus API Key tersimpan
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                                        <div className="sm:col-span-5">
                                            <label className="mb-1 block text-[12px] font-semibold">Mode Header</label>
                                            <CustomSelect
                                                size="sm"
                                                value={form.data.openwa_auth_mode}
                                                onChange={(val) => form.setData('openwa_auth_mode', val)}
                                                options={[
                                                    { value: 'both', label: 'api_key + Bearer' },
                                                    { value: 'api_key', label: 'Header api_key' },
                                                    { value: 'bearer', label: 'Authorization: Bearer' },
                                                    { value: 'x_api_key', label: 'Header x-api-key' },
                                                    { value: 'none', label: 'Tanpa Autentikasi' },
                                                ]}
                                            />
                                        </div>
                                        <div className="sm:col-span-4">
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                Session / Device
                                            </label>
                                            <input
                                                type="text"
                                                value={form.data.openwa_session_name}
                                                onChange={(e) => form.setData('openwa_session_name', e.target.value)}
                                                placeholder="default"
                                                className="h-[34px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[12px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div className="sm:col-span-3">
                                            <label className="mb-1 block text-[12px] font-semibold">Timeout (d)</label>
                                            <input
                                                type="number"
                                                min={3}
                                                max={60}
                                                value={form.data.openwa_timeout_seconds}
                                                onChange={(e) =>
                                                    form.setData('openwa_timeout_seconds', Number(e.target.value))
                                                }
                                                className="h-[34px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-2.5 text-[12px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Right: New Applicant WA Alerts + Group @g.us */}
                                <div className="space-y-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5 lg:col-span-6">
                                    <div className="flex items-start justify-between gap-2.5 border-b border-[var(--border-default)] pb-2.5">
                                        <div className="flex items-start gap-2">
                                            <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#01a9ac]" />
                                            <div>
                                                <h3 className="m-0 text-[13px] font-bold text-[var(--text-heading)]">
                                                    Notifikasi WA Pendaftar Baru
                                                </h3>
                                                <p className="m-0 text-[11px] text-[var(--text-muted)]">
                                                    Kirim otomatis ke nomor tujuan & grup WA panitia.
                                                </p>
                                            </div>
                                        </div>
                                        <ToggleSwitch
                                            size="sm"
                                            variant="success"
                                            checked={form.data.notify_new_applicant_enabled}
                                            onChange={(val) => form.setData('notify_new_applicant_enabled', val)}
                                            ariaLabel="Aktifkan notifikasi WA pendaftar baru"
                                        />
                                    </div>

                                    {!form.data.notify_new_applicant_enabled ? (
                                        <div className="rounded-[3px] border border-dashed border-[var(--border-default)] px-3.5 py-6 text-center text-[12px] text-[var(--text-muted)]">
                                            Aktifkan saklar di kanan atas untuk mengatur kejadian pemicu, daftar nomor
                                            WA tujuan, serta grup WhatsApp koordinasi (<code>@g.us</code>).
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                                <ToggleRow
                                                    size="sm"
                                                    checked={form.data.notify_on_register}
                                                    onChange={(val) => form.setData('notify_on_register', val)}
                                                    label={
                                                        <span className="text-[11.5px] font-semibold">Daftar Awal</span>
                                                    }
                                                    className="rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5"
                                                />
                                                <ToggleRow
                                                    size="sm"
                                                    checked={form.data.notify_on_submit}
                                                    onChange={(val) => form.setData('notify_on_submit', val)}
                                                    label={
                                                        <span className="text-[11.5px] font-semibold">Kirim Final</span>
                                                    }
                                                    className="rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5"
                                                />
                                                <ToggleRow
                                                    size="sm"
                                                    checked={form.data.notify_on_manual_create}
                                                    onChange={(val) => form.setData('notify_on_manual_create', val)}
                                                    label={
                                                        <span className="text-[11.5px] font-semibold">
                                                            Input Manual
                                                        </span>
                                                    }
                                                    className="rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5"
                                                />
                                            </div>

                                            <div>
                                                <div className="mb-1 flex items-center justify-between gap-2">
                                                    <label
                                                        htmlFor="notify-recipient-phones"
                                                        className="text-[12px] font-semibold text-[var(--text-heading)]"
                                                    >
                                                        Nomor WA Tujuan
                                                    </label>
                                                    <span className="rounded-[2px] bg-[#01a9ac]/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#01a9ac]">
                                                        {parsedRecipientCount}/20 nomor
                                                    </span>
                                                </div>
                                                <textarea
                                                    id="notify-recipient-phones"
                                                    rows={2}
                                                    value={form.data.notify_recipient_phones_text}
                                                    onChange={(e) =>
                                                        form.setData('notify_recipient_phones_text', e.target.value)
                                                    }
                                                    placeholder="081234567890, 085612345678 (baris baru / koma)"
                                                    className={`w-full rounded-[2px] border bg-[var(--surface-input)] px-3 py-1.5 font-mono text-[12px] outline-none focus:border-[#01a9ac] ${
                                                        form.errors.notify_recipient_phones_text
                                                            ? 'border-[#fe5d70]'
                                                            : 'border-[var(--border-input)]'
                                                    }`}
                                                />
                                                {form.errors.notify_recipient_phones_text && (
                                                    <p className="mt-1 mb-0 text-[11.5px] font-medium text-[#fe5d70]">
                                                        {form.errors.notify_recipient_phones_text}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="space-y-2 border-t border-[var(--border-default)] pt-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <ToggleRow
                                                        size="sm"
                                                        variant="success"
                                                        checked={form.data.notify_send_to_group}
                                                        onChange={(val) => form.setData('notify_send_to_group', val)}
                                                        label={
                                                            <span className="text-[12px] font-semibold">
                                                                Kirim ke Grup WA Panitia (<code>@g.us</code>)
                                                            </span>
                                                        }
                                                    />
                                                    {form.data.notify_send_to_group && (
                                                        <span className="shrink-0 rounded-[2px] bg-[#0ac282]/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#07885b] dark:text-[#0df3a3]">
                                                            {parsedGroupCount}/10 grup
                                                        </span>
                                                    )}
                                                </div>

                                                {form.data.notify_send_to_group && (
                                                    <div>
                                                        <textarea
                                                            id="notify-group-ids"
                                                            rows={2}
                                                            value={form.data.notify_group_ids_text}
                                                            onChange={(e) =>
                                                                form.setData('notify_group_ids_text', e.target.value)
                                                            }
                                                            placeholder="120363042859123456@g.us"
                                                            className={`w-full rounded-[2px] border bg-[var(--surface-input)] px-3 py-1.5 font-mono text-[12px] outline-none focus:border-[#0ac282] ${
                                                                form.errors.notify_group_ids_text
                                                                    ? 'border-[#fe5d70]'
                                                                    : 'border-[var(--border-input)]'
                                                            }`}
                                                        />
                                                        {form.errors.notify_group_ids_text && (
                                                            <p className="mt-1 mb-0 text-[11.5px] font-medium text-[#fe5d70]">
                                                                {form.errors.notify_group_ids_text}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex justify-end border-t border-[var(--border-default)] pt-3.5">
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="inline-flex h-[36px] cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:opacity-60"
                        >
                            <Save className="h-4 w-4" />
                            <span>{form.processing ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
                        </button>
                    </div>
                </form>

                {activeTab === 'openwa' && (
                    <div className="mt-5 space-y-4 border-t border-[var(--border-default)] pt-4">
                        {/* Full-width compact single-row OpenWA test bar */}
                        <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="m-0 text-[13px] font-bold text-[var(--text-heading)]">
                                    Uji Kirim Pesan OpenWA (Nomor Pribadi / Grup <code>@g.us</code>)
                                </h3>
                                <span className="text-[11px] text-[var(--text-muted)]">
                                    Simpan pengaturan terlebih dahulu sebelum mengirim tes.
                                </span>
                            </div>
                            <form
                                onSubmit={handleTestOpenWa}
                                noValidate
                                className="grid grid-cols-1 gap-2.5 lg:grid-cols-12 lg:items-start"
                            >
                                <div className="lg:col-span-4">
                                    <input
                                        type="text"
                                        required
                                        maxLength={40}
                                        value={testWaForm.data.phone}
                                        onChange={(e) => testWaForm.setData('phone', e.target.value)}
                                        placeholder="081234567890 atau 120363...@g.us"
                                        className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 font-mono text-[12px] outline-none focus:border-[#01a9ac]"
                                    />
                                    {testWaForm.errors.phone && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">
                                            {testWaForm.errors.phone}
                                        </p>
                                    )}
                                </div>
                                <div className="lg:col-span-6">
                                    <input
                                        type="text"
                                        required
                                        value={testWaForm.data.message}
                                        onChange={(e) => testWaForm.setData('message', e.target.value)}
                                        placeholder="Isi pesan tes..."
                                        className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                    />
                                    {testWaForm.errors.message && (
                                        <p className="mt-1 mb-0 text-[11.5px] text-[#fe5d70]">
                                            {testWaForm.errors.message}
                                        </p>
                                    )}
                                </div>
                                <div className="lg:col-span-2">
                                    <button
                                        type="submit"
                                        disabled={testWaForm.processing}
                                        className="inline-flex h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 text-[12px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                                    >
                                        <Send className="h-3.5 w-3.5" />
                                        <span>{testWaForm.processing ? 'Mengirim...' : 'Kirim Tes'}</span>
                                    </button>
                                </div>
                            </form>
                        </div>

                        {notificationTemplates.length > 0 && (
                            <div className="space-y-2.5">
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <h3 className="m-0 text-[13.5px] font-bold text-[var(--text-heading)]">
                                        Template Pesan WhatsApp Otomatis
                                    </h3>
                                    <p className="m-0 text-[11px] text-[var(--text-muted)]">
                                        Variabel: <code>{'{{name}}'}</code>, <code>{'{{registration_number}}'}</code>,{' '}
                                        <code>{'{{school_name}}'}</code>, <code>{'{{major_name}}'}</code>,{' '}
                                        <code>{'{{note}}'}</code> · Panitia: <code>{'{{event_label}}'}</code>,{' '}
                                        <code>{'{{previous_school}}'}</code>, <code>{'{{phone_wa}}'}</code>,{' '}
                                        <code>{'{{track_name}}'}</code>, <code>{'{{status_label}}'}</code>,{' '}
                                        <code>{'{{submitted_at}}'}</code>
                                    </p>
                                </div>
                                <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
                                    {notificationTemplates.map((tpl) => {
                                        const draft = templateDrafts[tpl.id] ?? {
                                            body_template: tpl.body_template,
                                            is_active: tpl.is_active,
                                        };
                                        return (
                                            <div
                                                key={tpl.id}
                                                className="space-y-2 rounded-[4px] border border-[var(--border-default)] p-3"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="truncate text-[12.5px] font-semibold">
                                                            {tpl.name}
                                                        </div>
                                                        <code className="text-[10.5px] text-[#01a9ac]">{tpl.code}</code>
                                                    </div>
                                                    <div className="inline-flex shrink-0 items-center gap-1.5 text-[11px]">
                                                        <ToggleSwitch
                                                            size="sm"
                                                            variant="success"
                                                            checked={draft.is_active}
                                                            onChange={(val) =>
                                                                setTemplateDrafts((prev) => ({
                                                                    ...prev,
                                                                    [tpl.id]: {
                                                                        ...draft,
                                                                        is_active: val,
                                                                    },
                                                                }))
                                                            }
                                                            ariaLabel={`Status aktif template ${tpl.name}`}
                                                        />
                                                        <span
                                                            className="cursor-pointer font-medium select-none"
                                                            onClick={() =>
                                                                setTemplateDrafts((prev) => ({
                                                                    ...prev,
                                                                    [tpl.id]: {
                                                                        ...draft,
                                                                        is_active: !draft.is_active,
                                                                    },
                                                                }))
                                                            }
                                                        >
                                                            Aktif
                                                        </span>
                                                    </div>
                                                </div>
                                                <textarea
                                                    rows={4}
                                                    value={draft.body_template}
                                                    onChange={(e) =>
                                                        setTemplateDrafts((prev) => ({
                                                            ...prev,
                                                            [tpl.id]: { ...draft, body_template: e.target.value },
                                                        }))
                                                    }
                                                    className="min-h-[96px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] p-2 text-[11.5px] leading-snug outline-none focus:border-[#01a9ac]"
                                                />
                                                <div className="flex justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSaveTemplate(tpl.id)}
                                                        className="inline-flex h-[28px] cursor-pointer items-center rounded-[2px] bg-[#01a9ac] px-3 text-[11px] font-semibold text-white hover:bg-[#018e91]"
                                                    >
                                                        Simpan Template
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div>
                            <h3 className="mt-0 mb-2 text-[13.5px] font-bold text-[var(--text-heading)]">
                                Log Pengiriman OpenWA ({notificationLogs.length} Terakhir)
                            </h3>
                            {notificationLogs.length === 0 ? (
                                <p className="m-0 text-[12px] text-[var(--text-muted)]">
                                    Belum ada riwayat pengiriman notifikasi WhatsApp.
                                </p>
                            ) : (
                                <div className="overflow-x-auto rounded-[4px] border border-[var(--border-default)]">
                                    <table className="w-full border-collapse text-left text-[12px]">
                                        <thead>
                                            <tr className="border-b border-[var(--border-table)] bg-[var(--surface-canvas)]">
                                                <th className="px-3 py-2 font-semibold">Waktu</th>
                                                <th className="px-3 py-2 font-semibold">Tujuan</th>
                                                <th className="px-3 py-2 font-semibold">Template</th>
                                                <th className="px-3 py-2 font-semibold">Status</th>
                                                <th className="px-3 py-2 font-semibold">Keterangan</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[var(--border-default)]">
                                            {notificationLogs.map((log) => (
                                                <tr key={log.id}>
                                                    <td className="px-3 py-1.5 font-mono text-[11px] whitespace-nowrap">
                                                        {formatDateTime(log.created_at)}
                                                    </td>
                                                    <td className="px-3 py-1.5 font-semibold">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="font-mono text-[11.5px]">
                                                                {log.recipient_phone}
                                                            </span>
                                                            {log.recipient_phone.endsWith('@g.us') && (
                                                                <span className="rounded-[2px] bg-[#2dcee3]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#19a7ba]">
                                                                    GRUP
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-1.5">{log.template_code || 'custom'}</td>
                                                    <td className="px-3 py-1.5">
                                                        <span
                                                            className={`rounded-[2px] px-2 py-0.5 text-[10px] font-semibold text-white uppercase ${
                                                                log.status === 'sent'
                                                                    ? 'bg-[#0ac282]'
                                                                    : log.status === 'failed'
                                                                      ? 'bg-[#fe5d70]'
                                                                      : 'bg-[#fe9365]'
                                                            }`}
                                                        >
                                                            {log.status}
                                                            {log.http_status ? ` (${log.http_status})` : ''}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-1.5 text-[var(--text-muted)]">
                                                        {log.error_message || log.endpoint_url || '—'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </AdmintyCard>
        </>
    );
}
