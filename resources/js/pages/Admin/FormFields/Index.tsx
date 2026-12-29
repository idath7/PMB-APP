import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUp,
    CheckCircle2,
    Download,
    Eye,
    EyeOff,
    ListChecks,
    Lock,
    Pencil,
    Plus,
    Printer,
    Save,
    Search,
    SlidersHorizontal,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { DynamicCustomFields } from '../../../components/spmb/DynamicCustomFields';
import { PrintableRegistrationForm } from '../../../components/spmb/PrintableRegistrationForm';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DateInput } from '../../../components/ui/DateInput';
import { NumericInput } from '../../../components/ui/NumericInput';
import { ToggleRow, ToggleSwitch } from '../../../components/ui/ToggleSwitch';
import { readUrlEnumParam, readUrlQueryParam, useLastViewQuerySync } from '../../../hooks/useLastViewQuery';
import type {
    CustomFieldValues,
    FormConfigData,
    FormFieldItem,
    FormFieldOption,
    PrintableFormSheetData,
    PrintFormConfigData,
    SharedProps,
} from '../../../types/spmb';

const SECTION_LABELS: Record<string, string> = {
    biodata: 'Biodata Siswa',
    asal_sekolah: 'Asal Sekolah',
    orang_tua: 'Data Orang Tua / Wali',
    tambahan: 'Data Tambahan',
};

const FIELD_TYPE_LABELS: Record<string, string> = {
    text: 'Teks Singkat',
    textarea: 'Paragraf / Teks Panjang',
    digits: 'Angka Kode (Hanya Digit)',
    phone: 'Nomor Telepon / WhatsApp',
    email: 'Alamat Email',
    number: 'Angka / Desimal',
    date: 'Tanggal (Kalender)',
    select: 'Dropdown Pilihan',
    radio: 'Pilihan Tunggal (Radio)',
    checkbox: 'Saklar Ya / Tidak (Toggle)',
};

const WIDTH_LABELS: Record<string, string> = {
    third: '1/3 Lebar',
    half: '1/2 Lebar',
    full: 'Lebar Penuh',
};

interface FormFieldsPageProps {
    fields: FormFieldItem[];
    formConfig: FormConfigData;
    printFormConfig: PrintFormConfigData;
    blankFormPreview: PrintableFormSheetData;
    openwaEnabled: boolean;
}

async function rasterToPdfJpeg(file: File, maxSide = 1200): Promise<File | null> {
    if (file.type === 'image/jpeg') return null;
    try {
        const bitmap = await createImageBitmap(file);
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
        return new File([blob], 'kop-pdf.jpg', { type: 'image/jpeg' });
    } catch {
        return null;
    }
}

const REGISTER_SYNC_KEYS = new Set(['full_name', 'previous_school_name', 'phone_wa', 'nisn']);

export default function FormFieldsIndex({
    fields,
    formConfig,
    printFormConfig,
    blankFormPreview,
    openwaEnabled,
}: FormFieldsPageProps) {
    const page = usePage<SharedProps>();
    const confirm = useConfirm();
    const [mainTab, setMainTab] = useState<'fields' | 'customize' | 'preview' | 'print'>(() =>
        readUrlEnumParam('tab', ['fields', 'customize', 'preview', 'print'] as const, 'fields'),
    );
    const [uploadingPrintSlot, setUploadingPrintSlot] = useState<string | null>(null);
    const [activeSection, setActiveSection] = useState<string>(() =>
        readUrlEnumParam('section', ['all', 'biodata', 'asal_sekolah', 'orang_tua', 'tambahan'] as const, 'all'),
    );
    const [searchTerm, setSearchTerm] = useState(() => readUrlQueryParam('q') ?? '');

    useEffect(() => {
        const nextTab = readUrlEnumParam('tab', ['fields', 'customize', 'preview', 'print'] as const, 'fields');
        const nextSection = readUrlEnumParam(
            'section',
            ['all', 'biodata', 'asal_sekolah', 'orang_tua', 'tambahan'] as const,
            'all',
        );
        const nextQ = readUrlQueryParam('q') ?? '';
        setMainTab((prev) => (prev === nextTab ? prev : nextTab));
        setActiveSection((prev) => (prev === nextSection ? prev : nextSection));
        setSearchTerm((prev) => (prev === nextQ ? prev : nextQ));
    }, [page.url]);

    useLastViewQuerySync({
        tab: mainTab === 'fields' ? null : mainTab,
        section: activeSection === 'all' ? null : activeSection,
        q: searchTerm.trim() || null,
    });
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<FormFieldItem | null>(null);
    const [optionRows, setOptionRows] = useState<FormFieldOption[]>([]);

    const [previewValues, setPreviewValues] = useState<CustomFieldValues>({});
    const [previewDate, setPreviewDate] = useState('');
    const [previewNisn, setPreviewNisn] = useState('');
    const [previewNik, setPreviewNik] = useState('');
    const [previewWa, setPreviewWa] = useState('');
    const [previewNpsn, setPreviewNpsn] = useState('');

    const fieldForm = useForm({
        section: 'tambahan',
        field_key: '',
        label: '',
        field_type: 'text',
        column_width: 'half',
        input_mask: '',
        min_length: '' as string | number,
        max_length: '' as string | number,
        default_value: '',
        placeholder: '',
        help_text: '',
        options: [] as FormFieldOption[],
        is_required: false,
        is_visible: true,
        sort_order: 100,
    });

    const byKey = useMemo(() => {
        const map = new Map<string, FormFieldItem>();
        for (const f of fields) map.set(f.field_key, f);
        return map;
    }, [fields]);

    const settingsForm = useForm({
        form_title: formConfig.form_title,
        form_subtitle: formConfig.form_subtitle,
        form_intro_notice: formConfig.form_intro_notice ?? '',
        section_biodata_title: formConfig.section_biodata_title,
        section_asal_sekolah_title: formConfig.section_asal_sekolah_title,
        section_orang_tua_title: formConfig.section_orang_tua_title,
        section_tambahan_title: formConfig.section_tambahan_title,
        declaration_text: formConfig.declaration_text,
        register_show_email: formConfig.register_show_email,
        register_require_email: formConfig.register_require_email,
        register_show_nisn: formConfig.register_show_nisn,
        register_require_nisn: formConfig.register_require_nisn,
        register_show_birth_date: formConfig.register_show_birth_date ?? true,
        register_require_birth_date: formConfig.register_require_birth_date ?? true,
        allow_shared_wa_registration: formConfig.allow_shared_wa_registration ?? true,
        max_accounts_per_phone: formConfig.max_accounts_per_phone ?? 10,
        unlimited_wa_phones_text: (formConfig.unlimited_wa_phones ?? []).join('\n'),
        allow_wa_otp_login: formConfig.allow_wa_otp_login,
        allow_wa_password_reset: formConfig.allow_wa_password_reset,
        register_title: formConfig.register_title,
        register_subtitle: formConfig.register_subtitle,
        register_email_label: formConfig.register_email_label,
        register_email_placeholder: formConfig.register_email_placeholder,
        register_phone_help: formConfig.register_phone_help,
        register_nisn_help: formConfig.register_nisn_help,
        register_birth_date_help:
            formConfig.register_birth_date_help ?? 'Sesuai Akta Kelahiran / KK. NISN diisi pada formulir lanjutan.',
        login_title: formConfig.login_title,
        login_subtitle: formConfig.login_subtitle,
        login_identifier_placeholder: formConfig.login_identifier_placeholder,
        reg_full_name_label: byKey.get('full_name')?.label ?? 'Nama Lengkap Calon Murid',
        reg_full_name_placeholder: byKey.get('full_name')?.placeholder ?? 'Sesuai Ijazah / Kartu Keluarga',
        reg_previous_school_label: byKey.get('previous_school_name')?.label ?? 'Asal Sekolah (SMP/MTs)',
        reg_previous_school_placeholder: byKey.get('previous_school_name')?.placeholder ?? 'Contoh: Nama SMP/MTs asal',
        reg_previous_school_help: byKey.get('previous_school_name')?.help_text ?? '',
        reg_phone_label: byKey.get('phone_wa')?.label ?? 'Nomor WhatsApp Aktif',
        reg_phone_placeholder: byKey.get('phone_wa')?.placeholder ?? '08xxxxxxxxxx',
        reg_birth_date_label: byKey.get('birth_date')?.label ?? 'Tanggal Lahir',
        reg_birth_date_placeholder: byKey.get('birth_date')?.placeholder ?? 'Pilih tanggal lahir...',
        reg_nisn_label: byKey.get('nisn')?.label ?? 'NISN',
        reg_nisn_placeholder: byKey.get('nisn')?.placeholder ?? '10 digit angka NISN',
    });

    const printForm = useForm({
        kop_mode: printFormConfig.kop_mode || 'standard',
        kop_align: printFormConfig.kop_align || 'center',
        kop_divider_style: printFormConfig.kop_divider_style || 'double',
        kop_line_1: printFormConfig.kop_line_1 ?? '',
        kop_line_2: printFormConfig.kop_line_2 ?? '',
        kop_line_3: printFormConfig.kop_line_3 ?? '',
        kop_line_4: printFormConfig.kop_line_4 ?? '',
        kop_left_logo_source: printFormConfig.kop_left_logo_source || 'school',
        kop_right_logo_source: printFormConfig.kop_right_logo_source || 'none',
        kop_logo_size_px: printFormConfig.kop_logo_size_px ?? 54,
        kop_banner_height_px: printFormConfig.kop_banner_height_px ?? 88,
        paper_size: printFormConfig.paper_size || 'a4',
        layout_density: printFormConfig.layout_density || 'compact',
        print_form_title: printFormConfig.print_form_title || 'FORMULIR PENDAFTARAN MURID BARU (SPMB)',
        print_form_subtitle: printFormConfig.print_form_subtitle ?? '',
        show_photo_box: printFormConfig.show_photo_box ?? true,
        show_qr_code: printFormConfig.show_qr_code ?? true,
        show_document_checklist: printFormConfig.show_document_checklist ?? true,
        show_declaration: printFormConfig.show_declaration ?? true,
        show_signature_block: printFormConfig.show_signature_block ?? true,
        signature_columns: printFormConfig.signature_columns ?? 3,
        signature_city: printFormConfig.signature_city ?? '',
        signature_left_label: printFormConfig.signature_left_label || 'Orang Tua / Wali',
        signature_center_label: printFormConfig.signature_center_label || 'Calon Murid',
        signature_right_label: printFormConfig.signature_right_label || 'Panitia Penerima',
        footer_note: printFormConfig.footer_note ?? '',
        allow_public_blank_form: printFormConfig.allow_public_blank_form ?? false,
    });

    function handleSavePrintSettings(event: FormEvent) {
        event.preventDefault();
        printForm.put('/admin/form-fields/print-settings', { preserveScroll: true });
    }

    async function handleUploadPrintAsset(
        slot: 'kop_left' | 'kop_right' | 'kop_banner',
        event: ChangeEvent<HTMLInputElement>,
    ) {
        const file = event.target.files?.[0];
        if (!file) return;
        setUploadingPrintSlot(slot);
        const pdfJpeg = await rasterToPdfJpeg(file, slot === 'kop_banner' ? 1400 : 360);
        router.post('/admin/form-fields/print-assets', pdfJpeg ? { slot, file, pdf_jpeg: pdfJpeg } : { slot, file }, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                if (slot === 'kop_left') printForm.setData('kop_left_logo_source', 'custom');
                if (slot === 'kop_right') printForm.setData('kop_right_logo_source', 'custom');
                if (slot === 'kop_banner') printForm.setData('kop_mode', 'image');
            },
            onFinish: () => {
                setUploadingPrintSlot(null);
                event.target.value = '';
            },
        });
    }

    async function handleDeletePrintAsset(slot: 'kop_left' | 'kop_right' | 'kop_banner') {
        const labels = {
            kop_left: 'Logo Kiri Kop Formulir',
            kop_right: 'Logo Kanan Kop Formulir',
            kop_banner: 'Gambar Kop Surat Utuh',
        };
        const ok = await confirm({
            title: `Hapus ${labels[slot]}`,
            message: `Hapus aset ${labels[slot]} saat ini?`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/form-fields/print-assets/${slot}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (slot === 'kop_left' && printForm.data.kop_left_logo_source === 'custom') {
                    printForm.setData('kop_left_logo_source', 'school');
                }
                if (slot === 'kop_right' && printForm.data.kop_right_logo_source === 'custom') {
                    printForm.setData('kop_right_logo_source', 'none');
                }
                if (slot === 'kop_banner' && printForm.data.kop_mode === 'image') {
                    printForm.setData('kop_mode', 'standard');
                }
            },
        });
    }

    const livePrintConfig: PrintFormConfigData = {
        ...printFormConfig,
        ...printForm.data,
        kop_line_1: printForm.data.kop_line_1 || null,
        kop_line_2: printForm.data.kop_line_2 || null,
        kop_line_3: printForm.data.kop_line_3 || null,
        kop_line_4: printForm.data.kop_line_4 || null,
        print_form_subtitle: printForm.data.print_form_subtitle || null,
        signature_city: printForm.data.signature_city || null,
        footer_note: printForm.data.footer_note || null,
    };

    // Keep Tab 2 inline field values in sync whenever Tab 1 edits a field
    useEffect(() => {
        settingsForm.setData((prev) => ({
            ...prev,
            reg_full_name_label: byKey.get('full_name')?.label ?? prev.reg_full_name_label,
            reg_full_name_placeholder: byKey.get('full_name')?.placeholder ?? '',
            reg_previous_school_label: byKey.get('previous_school_name')?.label ?? prev.reg_previous_school_label,
            reg_previous_school_placeholder: byKey.get('previous_school_name')?.placeholder ?? '',
            reg_previous_school_help: byKey.get('previous_school_name')?.help_text ?? '',
            reg_phone_label: byKey.get('phone_wa')?.label ?? prev.reg_phone_label,
            reg_phone_placeholder: byKey.get('phone_wa')?.placeholder ?? '',
            reg_birth_date_label: byKey.get('birth_date')?.label ?? prev.reg_birth_date_label,
            reg_birth_date_placeholder: byKey.get('birth_date')?.placeholder ?? '',
            reg_nisn_label: byKey.get('nisn')?.label ?? prev.reg_nisn_label,
            reg_nisn_placeholder: byKey.get('nisn')?.placeholder ?? '',
        }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fields]);

    const filteredFields = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return fields.filter((f) => {
            if (activeSection !== 'all' && f.section !== activeSection) return false;
            if (!q) return true;
            return (
                f.label.toLowerCase().includes(q) ||
                f.field_key.toLowerCase().includes(q) ||
                (f.help_text ?? '').toLowerCase().includes(q)
            );
        });
    }, [fields, activeSection, searchTerm]);

    const sectionOrderLookup = useMemo(() => {
        const grouped = new Map<string, FormFieldItem[]>();
        for (const f of fields) {
            const list = grouped.get(f.section) ?? [];
            list.push(f);
            grouped.set(f.section, list);
        }
        return grouped;
    }, [fields]);

    function openCreate() {
        setEditing(null);
        fieldForm.clearErrors();
        setOptionRows([
            { value: '', label: '' },
            { value: '', label: '' },
        ]);
        fieldForm.setData({
            section: activeSection === 'all' ? 'tambahan' : activeSection,
            field_key: '',
            label: '',
            field_type: 'text',
            column_width: 'half',
            input_mask: '',
            min_length: '',
            max_length: '',
            default_value: '',
            placeholder: '',
            help_text: '',
            options: [],
            is_required: false,
            is_visible: true,
            sort_order: (fields.length + 1) * 10,
        });
        setModalOpen(true);
    }

    function openEdit(field: FormFieldItem) {
        setEditing(field);
        fieldForm.clearErrors();
        const opts = field.options_json ?? [];
        setOptionRows(opts.length > 0 ? opts : [{ value: '', label: '' }]);
        fieldForm.setData({
            section: field.section,
            field_key: field.field_key,
            label: field.label,
            field_type: field.field_type,
            column_width: field.column_width || 'half',
            input_mask: field.input_mask ?? '',
            min_length: field.min_length ?? '',
            max_length: field.max_length ?? '',
            default_value: field.default_value ?? '',
            placeholder: field.placeholder ?? '',
            help_text: field.help_text ?? '',
            options: opts,
            is_required: field.is_required,
            is_visible: field.is_visible,
            sort_order: field.sort_order,
        });
        setModalOpen(true);
    }

    function handleFieldSubmit(event: FormEvent) {
        event.preventDefault();
        const cleanOptions = optionRows
            .map((o) => ({ value: o.value.trim(), label: o.label.trim() }))
            .filter((o) => o.label.length > 0);
        const minLen = String(fieldForm.data.min_length).trim() !== '' ? Number(fieldForm.data.min_length) : null;
        const maxLen = String(fieldForm.data.max_length).trim() !== '' ? Number(fieldForm.data.max_length) : null;

        const payload = {
            ...fieldForm.data,
            min_length: minLen,
            max_length: maxLen,
            options: cleanOptions,
        };

        if (editing) {
            router.put(`/admin/form-fields/${editing.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            router.post('/admin/form-fields', payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    }

    function handleSettingsSubmit(event: FormEvent) {
        event.preventDefault();
        settingsForm.put('/admin/form-fields/settings', { preserveScroll: true });
    }

    function quickToggle(field: FormFieldItem, key: 'is_visible' | 'is_required') {
        if (field.is_locked) return;
        const nextVisible = key === 'is_visible' ? !field.is_visible : field.is_visible;
        const nextRequired = key === 'is_required' ? !field.is_required : nextVisible ? field.is_required : false;
        router.put(
            `/admin/form-fields/${field.id}`,
            {
                section: field.section,
                label: field.label,
                field_type: field.field_type,
                column_width: field.column_width || 'half',
                input_mask: field.input_mask ?? '',
                min_length: field.min_length,
                max_length: field.max_length,
                default_value: field.default_value ?? '',
                placeholder: field.placeholder ?? '',
                help_text: field.help_text ?? '',
                options: field.options_json ?? [],
                is_visible: nextVisible,
                is_required: nextRequired,
                sort_order: field.sort_order,
            },
            { preserveScroll: true },
        );
    }

    function handleReorder(fieldId: number, direction: 'up' | 'down') {
        router.post('/admin/form-fields/reorder', { field_id: fieldId, direction }, { preserveScroll: true });
    }

    async function handleDelete(field: FormFieldItem) {
        if (field.is_system) return;
        const ok = await confirm({
            title: 'Hapus Field Kustom',
            message: `Hapus field "${field.label}" dari formulir pendaftaran? Data pendaftar lama tetap aman tersimpan.`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete(`/admin/form-fields/${field.id}`, { preserveScroll: true });
    }

    const sectionTabs = [
        { key: 'all', label: `Semua (${fields.length})` },
        { key: 'biodata', label: 'Biodata Siswa' },
        { key: 'asal_sekolah', label: 'Asal Sekolah' },
        { key: 'orang_tua', label: 'Orang Tua / Wali' },
        { key: 'tambahan', label: 'Data Tambahan' },
    ];

    const customFieldCount = fields.filter((f) => !f.is_system).length;

    return (
        <>
            <Head title="Kelola & Kustomisasi Formulir" />
            <PageHeader
                title="Kelola & Kustomisasi Formulir Pendaftaran"
                description="Atur susunan field, lebar kolom, aturan angka/validasi, judul tiap bagian, opsi registrasi akun, hingga pratinjau utuh formulir calon murid."
                icon={<ListChecks className="h-6 w-6" />}
                iconBgClass="bg-[#01a9ac]"
                breadcrumbs={[{ label: 'Master SPMB' }, { label: 'Kelola Formulir' }]}
                actions={
                    <div className="flex flex-wrap gap-2">
                        <a
                            href="/admin/form-fields/blank-form-print"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-[12.5px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                        >
                            <Printer className="h-4 w-4 text-[#01a9ac]" />
                            <span>Cetak Kosongan</span>
                        </a>
                        <a
                            href="/admin/form-fields/blank-form.pdf?download=1"
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] bg-[#404E67] px-3 py-2 text-[12.5px] font-semibold text-white hover:opacity-90"
                        >
                            <Download className="h-4 w-4" />
                            <span>PDF Kosongan</span>
                        </a>
                        <button
                            type="button"
                            onClick={openCreate}
                            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            <Plus className="h-4 w-4" />
                            <span>Tambah Field Kustom</span>
                        </button>
                    </div>
                }
            />

            {/* Primary 4-Tab Switcher */}
            <div className="mb-5 flex overflow-x-auto rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] p-1.5 shadow-xs">
                {[
                    {
                        key: 'fields' as const,
                        label: `1. Daftar & Susun Field (${fields.length})`,
                        icon: <ListChecks className="h-4 w-4" />,
                    },
                    {
                        key: 'customize' as const,
                        label: '2. Kustomisasi Formulir & Opsi Daftar/Login',
                        icon: <SlidersHorizontal className="h-4 w-4" />,
                    },
                    {
                        key: 'preview' as const,
                        label: '3. Pratinjau Interaktif Formulir Utuh',
                        icon: <Eye className="h-4 w-4" />,
                    },
                    {
                        key: 'print' as const,
                        label: '4. Cetak, Kop & Logo Formulir',
                        icon: <Printer className="h-4 w-4" />,
                    },
                ].map((tab) => {
                    const active = mainTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setMainTab(tab.key)}
                            className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-[4px] px-4 py-2 text-[13px] font-semibold transition-all ${
                                active
                                    ? 'bg-[#01a9ac] text-white shadow-xs'
                                    : 'text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-heading)] dark:hover:bg-white/5'
                            }`}
                        >
                            {tab.icon}
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </div>

            {/* TAB 1: Field Builder & Reorder */}
            {mainTab === 'fields' && (
                <>
                    <div className="mb-4 rounded-[5px] border-l-4 border-[#01a9ac] bg-[var(--surface-card)] p-4 text-[13px] shadow-xs">
                        <strong>Kolom Inti Terkunci:</strong> Kolom bertanda gembok (Nama Lengkap, NISN, Jenis Kelamin,
                        Tempat Lahir, No. WA, Alamat, Asal Sekolah) tetap wajib tampil demi validitas seleksi, namun{' '}
                        <strong>label, placeholder, petunjuk, lebar kolom, dan urutannya</strong> dapat Anda kustomisasi
                        penuh. Saat ini tersedia <strong>{customFieldCount}</strong> field kustom tambahan.
                    </div>

                    <AdmintyCard noPadding topBorder="primary">
                        <div className="flex flex-col gap-3 border-b border-[var(--border-default)] px-4 pt-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex overflow-x-auto">
                                {sectionTabs.map((tab) => {
                                    const active = activeSection === tab.key;
                                    return (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            onClick={() => setActiveSection(tab.key)}
                                            className={`relative shrink-0 cursor-pointer px-3.5 py-2 text-[12.5px] font-semibold transition-colors ${
                                                active
                                                    ? 'text-[#01a9ac]'
                                                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                                            }`}
                                        >
                                            {tab.label}
                                            {active && (
                                                <span className="absolute right-1 bottom-0 left-1 h-[2.5px] rounded-full bg-[#01a9ac]" />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="relative w-full sm:w-64">
                                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                                <input
                                    type="text"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder="Cari nama / kode field..."
                                    className="min-h-[36px] w-full rounded-[3px] border border-[var(--border-input)] bg-[var(--surface-input)] py-1.5 pr-3 pl-8 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-[13px]">
                                <thead>
                                    <tr className="border-b border-[var(--border-table)] bg-[var(--surface-canvas)] text-[var(--text-heading)]">
                                        <th className="py-3 pr-3 pl-5 font-semibold">Label & Kode Field</th>
                                        <th className="px-3 py-3 font-semibold">Bagian</th>
                                        <th className="px-3 py-3 font-semibold">Tipe & Lebar</th>
                                        <th className="px-3 py-3 text-center font-semibold">Urutan</th>
                                        <th className="px-3 py-3 text-center font-semibold">Tampil</th>
                                        <th className="px-3 py-3 text-center font-semibold">Wajib</th>
                                        <th className="py-3 pr-5 pl-3 text-right font-semibold">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--border-default)]">
                                    {filteredFields.map((field) => {
                                        const siblings = sectionOrderLookup.get(field.section) ?? [];
                                        const idxInSection = siblings.findIndex((s) => s.id === field.id);
                                        const canUp = idxInSection > 0;
                                        const canDown = idxInSection >= 0 && idxInSection + 1 < siblings.length;

                                        return (
                                            <tr
                                                key={field.id}
                                                className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                                            >
                                                <td className="py-3.5 pr-3 pl-5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="font-semibold text-[var(--text-heading)]">
                                                            {field.label}
                                                        </span>
                                                        {field.is_locked ? (
                                                            <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#404E67] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                                                <Lock className="h-2.5 w-2.5" />
                                                                <span>Inti</span>
                                                            </span>
                                                        ) : field.is_system ? (
                                                            <span className="rounded-[3px] bg-[#2dcee3] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                                                Bawaan
                                                            </span>
                                                        ) : (
                                                            <span className="rounded-[3px] bg-[#0ac282] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                                                Kustom
                                                            </span>
                                                        )}
                                                        {REGISTER_SYNC_KEYS.has(field.field_key) && (
                                                            <span className="rounded-[3px] bg-[#01a9ac]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#01a9ac]">
                                                                Tampil di /daftar
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                                                        <code>{field.field_key}</code>
                                                        {field.min_length || field.max_length
                                                            ? ` · ${field.min_length ?? 0}–${field.max_length ?? '∞'} kar`
                                                            : ''}
                                                        {field.help_text ? ` · ${field.help_text}` : ''}
                                                    </div>
                                                    {field.placeholder && (
                                                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)] italic">
                                                            Placeholder: “{field.placeholder}”
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3.5 text-[12.5px]">
                                                    {SECTION_LABELS[field.section] ?? field.section}
                                                </td>
                                                <td className="px-3 py-3.5 text-[12px]">
                                                    <div className="font-medium text-[var(--text-heading)]">
                                                        {FIELD_TYPE_LABELS[field.field_type] ?? field.field_type}
                                                    </div>
                                                    <div className="text-[11px] text-[var(--text-muted)]">
                                                        Kolom: {WIDTH_LABELS[field.column_width] ?? '1/2 Lebar'}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5 text-center">
                                                    <div className="inline-flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            disabled={!canUp}
                                                            onClick={() => handleReorder(field.id, 'up')}
                                                            title="Naikkan Urutan"
                                                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[var(--border-default)] hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:cursor-not-allowed disabled:opacity-35"
                                                        >
                                                            <ArrowUp className="h-3.5 w-3.5" />
                                                        </button>
                                                        <span className="min-w-[26px] font-mono text-[11.5px]">
                                                            {field.sort_order}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            disabled={!canDown}
                                                            onClick={() => handleReorder(field.id, 'down')}
                                                            title="Turunkan Urutan"
                                                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[var(--border-default)] hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:cursor-not-allowed disabled:opacity-35"
                                                        >
                                                            <ArrowDown className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5 text-center">
                                                    <button
                                                        type="button"
                                                        disabled={field.is_locked}
                                                        onClick={() => quickToggle(field, 'is_visible')}
                                                        className={`inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2.5 py-1 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-75 ${
                                                            field.is_visible ? 'bg-[#0ac282]' : 'bg-[#919aa3]'
                                                        }`}
                                                    >
                                                        {field.is_visible ? (
                                                            <Eye className="h-3 w-3" />
                                                        ) : (
                                                            <EyeOff className="h-3 w-3" />
                                                        )}
                                                        <span>{field.is_visible ? 'Tampil' : 'Sembunyi'}</span>
                                                    </button>
                                                </td>
                                                <td className="px-3 py-3.5 text-center">
                                                    <button
                                                        type="button"
                                                        disabled={field.is_locked || !field.is_visible}
                                                        onClick={() => quickToggle(field, 'is_required')}
                                                        className={`cursor-pointer rounded-[4px] px-2.5 py-1 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${
                                                            field.is_required ? 'bg-[#fe5d70]' : 'bg-[#404E67]/70'
                                                        }`}
                                                    >
                                                        {field.is_required ? 'Wajib' : 'Opsional'}
                                                    </button>
                                                </td>
                                                <td className="py-3.5 pr-5 pl-3 text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEdit(field)}
                                                            className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-[#01a9ac] px-2.5 py-1 text-[12px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                                        >
                                                            <Pencil className="h-3 w-3" />
                                                            <span>Edit</span>
                                                        </button>
                                                        {!field.is_system && (
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleDelete(field)}
                                                                aria-label={`Hapus ${field.label}`}
                                                                className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1.5 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </AdmintyCard>
                </>
            )}

            {/* TAB 2: Form Appearance & Registration/Login Customization */}
            {mainTab === 'customize' && (
                <form onSubmit={handleSettingsSubmit} noValidate className="space-y-6">
                    <AdmintyCard
                        title="Kustomisasi Judul, Panduan & Bagian Formulir Pendaftaran"
                        subtitle="Teks ini tampil langsung di halaman pengisian biodata Portal Calon Murid"
                        topBorder="primary"
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div className="md:col-span-2">
                                <label className="mb-1 block text-[13px] font-semibold">Judul Utama Formulir *</label>
                                <input
                                    type="text"
                                    value={settingsForm.data.form_title}
                                    onChange={(e) => settingsForm.setData('form_title', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                                {settingsForm.errors.form_title && (
                                    <p className="mt-1 mb-0 text-[12px] text-[#fe5d70]">
                                        {settingsForm.errors.form_title}
                                    </p>
                                )}
                            </div>

                            <div className="md:col-span-2">
                                <label className="mb-1 block text-[13px] font-semibold">Subjudul Formulir *</label>
                                <input
                                    type="text"
                                    value={settingsForm.data.form_subtitle}
                                    onChange={(e) => settingsForm.setData('form_subtitle', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>

                            <div className="md:col-span-2">
                                <label className="mb-1 block text-[13px] font-semibold">
                                    Catatan / Panduan Pengisian (Opsional)
                                </label>
                                <textarea
                                    rows={2}
                                    value={settingsForm.data.form_intro_notice}
                                    onChange={(e) => settingsForm.setData('form_intro_notice', e.target.value)}
                                    placeholder="Contoh: Pastikan nama lengkap dan tanggal lahir sesuai Kartu Keluarga dan Ijazah SMP/MTs."
                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">Judul Bagian Biodata *</label>
                                <input
                                    type="text"
                                    value={settingsForm.data.section_biodata_title}
                                    onChange={(e) => settingsForm.setData('section_biodata_title', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    Judul Bagian Asal Sekolah *
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.data.section_asal_sekolah_title}
                                    onChange={(e) => settingsForm.setData('section_asal_sekolah_title', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    Judul Bagian Orang Tua / Wali *
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.data.section_orang_tua_title}
                                    onChange={(e) => settingsForm.setData('section_orang_tua_title', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-[13px] font-semibold">
                                    Judul Bagian Data Tambahan *
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.data.section_tambahan_title}
                                    onChange={(e) => settingsForm.setData('section_tambahan_title', e.target.value)}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>

                            <div className="md:col-span-2">
                                <label className="mb-1 block text-[13px] font-semibold">
                                    Teks Pernyataan Keabsahan Data *
                                </label>
                                <textarea
                                    rows={2}
                                    value={settingsForm.data.declaration_text}
                                    onChange={(e) => settingsForm.setData('declaration_text', e.target.value)}
                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                />
                            </div>
                        </div>
                    </AdmintyCard>

                    <AdmintyCard
                        title="Kustomisasi Teks, Label & Placeholder Halaman Daftar (/daftar)"
                        subtitle="Seluruh perubahan label, placeholder, dan teks bantuan langsung aktif di /daftar sekaligus tersinkron ke /portal dan Input Manual Panitia"
                        topBorder="success"
                    >
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-[13px] font-semibold">
                                        Judul Halaman Daftar (`/daftar`) *
                                    </label>
                                    <input
                                        type="text"
                                        value={settingsForm.data.register_title}
                                        onChange={(e) => settingsForm.setData('register_title', e.target.value)}
                                        className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[13px] font-semibold">
                                        Subjudul Halaman Daftar *
                                    </label>
                                    <input
                                        type="text"
                                        value={settingsForm.data.register_subtitle}
                                        onChange={(e) => settingsForm.setData('register_subtitle', e.target.value)}
                                        className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                {/* Nama Lengkap */}
                                <div className="space-y-2.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                                    <div className="text-[12.5px] font-bold text-[var(--text-heading)]">
                                        Kolom Nama Lengkap (<code>full_name</code>)
                                    </div>
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">Label</label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.reg_full_name_label}
                                                onChange={(e) =>
                                                    settingsForm.setData('reg_full_name_label', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                Placeholder
                                            </label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.reg_full_name_placeholder}
                                                onChange={(e) =>
                                                    settingsForm.setData('reg_full_name_placeholder', e.target.value)
                                                }
                                                placeholder="Sesuai Ijazah / Kartu Keluarga"
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Asal Sekolah */}
                                <div className="space-y-2.5 rounded-[4px] border border-[#01a9ac]/40 bg-[#01a9ac]/5 p-3.5">
                                    <div className="text-[12.5px] font-bold text-[var(--text-heading)]">
                                        Kolom Asal Sekolah (<code>previous_school_name</code>)
                                    </div>
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">Label</label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.reg_previous_school_label}
                                                onChange={(e) =>
                                                    settingsForm.setData('reg_previous_school_label', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                Placeholder
                                            </label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.reg_previous_school_placeholder}
                                                onChange={(e) =>
                                                    settingsForm.setData(
                                                        'reg_previous_school_placeholder',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Contoh: Nama SMP/MTs asal"
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div className="sm:col-span-2">
                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                Teks Bantuan (Opsional)
                                            </label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.reg_previous_school_help}
                                                onChange={(e) =>
                                                    settingsForm.setData('reg_previous_school_help', e.target.value)
                                                }
                                                placeholder="Contoh: Tulis nama lengkap SMP/MTs sesuai rapor"
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* WhatsApp */}
                                <div className="space-y-2.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                                    <div className="text-[12.5px] font-bold text-[var(--text-heading)]">
                                        Kolom Nomor WhatsApp (<code>phone_wa</code>)
                                    </div>
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">Label</label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.reg_phone_label}
                                                onChange={(e) =>
                                                    settingsForm.setData('reg_phone_label', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                Placeholder
                                            </label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.reg_phone_placeholder}
                                                onChange={(e) =>
                                                    settingsForm.setData('reg_phone_placeholder', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div className="sm:col-span-2">
                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                Petunjuk Nomor WA di `/daftar`
                                            </label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.register_phone_help}
                                                onChange={(e) =>
                                                    settingsForm.setData('register_phone_help', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Tanggal Lahir (menggantikan NISN di halaman /daftar agar mudah bagi siswa SMP/MTs) */}
                                <div className="space-y-2.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[12.5px] font-bold text-[var(--text-heading)]">
                                            Kolom Tanggal Lahir pada <code>/daftar</code>
                                        </span>
                                        <div className="flex flex-wrap items-center gap-4 text-[11.5px]">
                                            <div className="inline-flex items-center gap-1.5">
                                                <ToggleSwitch
                                                    size="sm"
                                                    checked={settingsForm.data.register_show_birth_date}
                                                    onChange={(checked) => {
                                                        settingsForm.setData((prev) => ({
                                                            ...prev,
                                                            register_show_birth_date: checked,
                                                            register_require_birth_date: checked
                                                                ? prev.register_require_birth_date
                                                                : false,
                                                        }));
                                                    }}
                                                    ariaLabel="Tampilkan kolom Tanggal Lahir di halaman daftar"
                                                />
                                                <span
                                                    className="cursor-pointer font-medium select-none"
                                                    onClick={() => {
                                                        const checked = !settingsForm.data.register_show_birth_date;
                                                        settingsForm.setData((prev) => ({
                                                            ...prev,
                                                            register_show_birth_date: checked,
                                                            register_require_birth_date: checked
                                                                ? prev.register_require_birth_date
                                                                : false,
                                                        }));
                                                    }}
                                                >
                                                    Tampil
                                                </span>
                                            </div>
                                            <div className="inline-flex items-center gap-1.5">
                                                <ToggleSwitch
                                                    size="sm"
                                                    variant="danger"
                                                    disabled={!settingsForm.data.register_show_birth_date}
                                                    checked={
                                                        settingsForm.data.register_show_birth_date &&
                                                        settingsForm.data.register_require_birth_date
                                                    }
                                                    onChange={(checked) =>
                                                        settingsForm.setData('register_require_birth_date', checked)
                                                    }
                                                    ariaLabel="Wajibkan kolom Tanggal Lahir di halaman daftar"
                                                />
                                                <span
                                                    className={`font-medium select-none ${
                                                        settingsForm.data.register_show_birth_date
                                                            ? 'cursor-pointer'
                                                            : 'opacity-50'
                                                    }`}
                                                    onClick={() => {
                                                        if (!settingsForm.data.register_show_birth_date) return;
                                                        settingsForm.setData(
                                                            'register_require_birth_date',
                                                            !settingsForm.data.register_require_birth_date,
                                                        );
                                                    }}
                                                >
                                                    Wajib
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">Label</label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.reg_birth_date_label}
                                                onChange={(e) =>
                                                    settingsForm.setData('reg_birth_date_label', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                Placeholder
                                            </label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.reg_birth_date_placeholder}
                                                onChange={(e) =>
                                                    settingsForm.setData('reg_birth_date_placeholder', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div className="sm:col-span-2">
                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                Petunjuk Tanggal Lahir di <code>/daftar</code>
                                            </label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.register_birth_date_help}
                                                onChange={(e) =>
                                                    settingsForm.setData('register_birth_date_help', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                            <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                                NISN tetap diisi pada formulir lanjutan (Langkah 2 Biodata di portal
                                                calon murid) dan dapat disesuaikan dari tab{' '}
                                                <strong>Daftar Kolom Formulir</strong>.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Email */}
                                <div className="space-y-2.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5 lg:col-span-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[12.5px] font-bold text-[var(--text-heading)]">
                                            Kolom Alamat Email pada `/daftar` (Opsional untuk siswa tanpa email)
                                        </span>
                                        <div className="flex flex-wrap items-center gap-4 text-[11.5px]">
                                            <div className="inline-flex items-center gap-1.5">
                                                <ToggleSwitch
                                                    size="sm"
                                                    checked={settingsForm.data.register_show_email}
                                                    onChange={(checked) => {
                                                        settingsForm.setData((prev) => ({
                                                            ...prev,
                                                            register_show_email: checked,
                                                            register_require_email: checked
                                                                ? prev.register_require_email
                                                                : false,
                                                        }));
                                                    }}
                                                    ariaLabel="Tampilkan kolom Email di halaman daftar"
                                                />
                                                <span
                                                    className="cursor-pointer font-medium select-none"
                                                    onClick={() => {
                                                        const checked = !settingsForm.data.register_show_email;
                                                        settingsForm.setData((prev) => ({
                                                            ...prev,
                                                            register_show_email: checked,
                                                            register_require_email: checked
                                                                ? prev.register_require_email
                                                                : false,
                                                        }));
                                                    }}
                                                >
                                                    Tampilkan
                                                </span>
                                            </div>
                                            <div className="inline-flex items-center gap-1.5">
                                                <ToggleSwitch
                                                    size="sm"
                                                    variant="danger"
                                                    disabled={!settingsForm.data.register_show_email}
                                                    checked={
                                                        settingsForm.data.register_show_email &&
                                                        settingsForm.data.register_require_email
                                                    }
                                                    onChange={(checked) =>
                                                        settingsForm.setData('register_require_email', checked)
                                                    }
                                                    ariaLabel="Wajibkan kolom Email di halaman daftar"
                                                />
                                                <span
                                                    className={`font-medium select-none ${
                                                        settingsForm.data.register_show_email
                                                            ? 'cursor-pointer'
                                                            : 'opacity-50'
                                                    }`}
                                                    onClick={() => {
                                                        if (!settingsForm.data.register_show_email) return;
                                                        settingsForm.setData(
                                                            'register_require_email',
                                                            !settingsForm.data.register_require_email,
                                                        );
                                                    }}
                                                >
                                                    Wajibkan Email
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">Label</label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.register_email_label}
                                                onChange={(e) =>
                                                    settingsForm.setData('register_email_label', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11.5px] font-semibold">
                                                Placeholder
                                            </label>
                                            <input
                                                type="text"
                                                value={settingsForm.data.register_email_placeholder}
                                                onChange={(e) =>
                                                    settingsForm.setData('register_email_placeholder', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </AdmintyCard>

                    <AdmintyCard
                        title="Kustomisasi Halaman Login (/login) & Fitur WhatsApp OTP"
                        subtitle="Sesuaikan judul, placeholder identitas, dan opsi masuk OTP WhatsApp"
                        topBorder="warning"
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div className="space-y-3 rounded-[4px] border border-[var(--border-default)] p-4">
                                <div>
                                    <label className="mb-1 block text-[12.5px] font-semibold">
                                        Judul Halaman Login (`/login`) *
                                    </label>
                                    <input
                                        type="text"
                                        value={settingsForm.data.login_title}
                                        onChange={(e) => settingsForm.setData('login_title', e.target.value)}
                                        className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[12.5px] font-semibold">
                                        Subjudul Halaman Login *
                                    </label>
                                    <input
                                        type="text"
                                        value={settingsForm.data.login_subtitle}
                                        onChange={(e) => settingsForm.setData('login_subtitle', e.target.value)}
                                        className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[12.5px] font-semibold">
                                        Placeholder Kolom Identitas (WA / NISN / Email)
                                    </label>
                                    <input
                                        type="text"
                                        value={settingsForm.data.login_identifier_placeholder}
                                        onChange={(e) =>
                                            settingsForm.setData('login_identifier_placeholder', e.target.value)
                                        }
                                        className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>
                            </div>

                            <div className="space-y-3 rounded-[4px] border border-[var(--border-default)] p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[13.5px] font-bold text-[var(--text-heading)]">
                                        Fitur WhatsApp OTP & Lupa Sandi
                                    </span>
                                    <span
                                        className={`rounded px-2 py-0.5 text-[10.5px] font-bold text-white ${
                                            openwaEnabled ? 'bg-[#0ac282]' : 'bg-[#fe9365]'
                                        }`}
                                    >
                                        {openwaEnabled ? 'WhatsApp Aktif' : 'WhatsApp Nonaktif'}
                                    </span>
                                </div>
                                <ToggleRow
                                    checked={settingsForm.data.allow_wa_otp_login}
                                    onChange={(val) => settingsForm.setData('allow_wa_otp_login', val)}
                                    variant="success"
                                    label={
                                        <span className="text-[13px]">
                                            Izinkan Masuk Cepat menggunakan Kode OTP WhatsApp
                                        </span>
                                    }
                                />
                                <ToggleRow
                                    checked={settingsForm.data.allow_wa_password_reset}
                                    onChange={(val) => settingsForm.setData('allow_wa_password_reset', val)}
                                    variant="success"
                                    label={
                                        <span className="text-[13px]">
                                            Izinkan Lupa Kata Sandi mandiri via Kode OTP WhatsApp
                                        </span>
                                    }
                                />
                                <p className="m-0 text-[11.5px] text-[var(--text-muted)]">
                                    Calon murid selalu bisa masuk dengan <strong>Nomor WhatsApp</strong>,{' '}
                                    <strong>NISN</strong>, atau <strong>Email</strong>. Untuk pengiriman kode OTP
                                    otomatis, aktifkan layanan WhatsApp pada menu <strong>Pengaturan</strong>.
                                </p>
                            </div>
                        </div>

                        {/* Pengaturan Nomor WA Bersama (Orang Tua / Guru / Wali Asrama Kolektif) */}
                        <div className="mt-5 space-y-4 rounded-[4px] border border-[#01a9ac]/35 bg-[#01a9ac]/[0.04] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h4 className="m-0 text-[13.5px] font-bold text-[var(--text-heading)]">
                                        Pengaturan Nomor WA Bersama (Orang Tua / Guru / Wali Kolektif)
                                    </h4>
                                    <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                                        Atur batas jumlah akun peserta yang boleh memakai 1 nomor WhatsApp yang sama,
                                        serta daftarkan nomor khusus guru/wali asrama agar bebas batas.
                                    </p>
                                </div>
                                <ToggleRow
                                    size="sm"
                                    variant="success"
                                    checked={settingsForm.data.allow_shared_wa_registration}
                                    onChange={(val) => settingsForm.setData('allow_shared_wa_registration', val)}
                                    label={
                                        <span className="text-[12.5px] font-semibold">Izinkan WA Dipakai Bersama</span>
                                    }
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                <div className="space-y-2.5">
                                    <label className="block text-[12.5px] font-semibold text-[var(--text-heading)]">
                                        Batas Maksimal Akun Peserta per 1 Nomor WA
                                    </label>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {[
                                            { val: 5, label: '5' },
                                            { val: 10, label: '10' },
                                            { val: 25, label: '25' },
                                            { val: 50, label: '50' },
                                            { val: 0, label: 'Tanpa Batas' },
                                        ].map((preset) => {
                                            const active = settingsForm.data.max_accounts_per_phone === preset.val;
                                            return (
                                                <button
                                                    key={preset.val}
                                                    type="button"
                                                    disabled={!settingsForm.data.allow_shared_wa_registration}
                                                    onClick={() =>
                                                        settingsForm.setData('max_accounts_per_phone', preset.val)
                                                    }
                                                    className={`min-h-[32px] cursor-pointer rounded-[3px] border px-2.5 py-1 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                                                        active
                                                            ? 'border-[#01a9ac] bg-[#01a9ac] text-white'
                                                            : 'border-[var(--border-default)] bg-[var(--surface-card)] hover:border-[#01a9ac]'
                                                    }`}
                                                >
                                                    {preset.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div className="flex items-center gap-2 pt-0.5">
                                        <input
                                            type="number"
                                            min={0}
                                            max={500}
                                            disabled={!settingsForm.data.allow_shared_wa_registration}
                                            value={settingsForm.data.max_accounts_per_phone}
                                            onChange={(e) =>
                                                settingsForm.setData(
                                                    'max_accounts_per_phone',
                                                    Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                                                )
                                            }
                                            className="w-[96px] rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-center font-mono text-[13px] font-semibold outline-none focus:border-[#01a9ac] disabled:opacity-50"
                                        />
                                        <span className="text-[12px] text-[var(--text-muted)]">
                                            akun (isi <strong>0</strong> untuk tanpa batas global, maks. 500)
                                        </span>
                                    </div>
                                    {settingsForm.errors.max_accounts_per_phone && (
                                        <p className="m-0 text-[12px] text-[#fe5d70]">
                                            {settingsForm.errors.max_accounts_per_phone}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block text-[12.5px] font-semibold text-[var(--text-heading)]">
                                        Daftar Nomor WA Kolektif Guru / Wali Asrama (Tanpa Batas)
                                    </label>
                                    <textarea
                                        rows={3}
                                        disabled={!settingsForm.data.allow_shared_wa_registration}
                                        value={settingsForm.data.unlimited_wa_phones_text}
                                        onChange={(e) =>
                                            settingsForm.setData('unlimited_wa_phones_text', e.target.value)
                                        }
                                        placeholder={'081234567890\n081398765432'}
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-3 py-2 font-mono text-[12.5px] outline-none focus:border-[#01a9ac] disabled:opacity-50"
                                    />
                                    <p className="m-0 text-[11px] text-[var(--text-muted)]">
                                        Satu nomor per baris (atau pisahkan dengan koma). Nomor dalam daftar ini bebas
                                        dari batas maksimal akun per WA.
                                    </p>
                                    {settingsForm.errors.unlimited_wa_phones_text && (
                                        <p className="m-0 text-[12px] text-[#fe5d70]">
                                            {settingsForm.errors.unlimited_wa_phones_text}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="mt-5 flex justify-end border-t border-[var(--border-default)] pt-4">
                            <button
                                type="submit"
                                disabled={settingsForm.processing}
                                className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[2px] bg-[#01a9ac] px-6 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91] disabled:opacity-60"
                            >
                                <Save className="h-4 w-4" />
                                <span>{settingsForm.processing ? 'Menyimpan...' : 'Simpan Kustomisasi Formulir'}</span>
                            </button>
                        </div>
                    </AdmintyCard>
                </form>
            )}

            {/* TAB 3: Full Interactive Form Preview */}
            {mainTab === 'preview' && (
                <div className="space-y-6">
                    <AdmintyCard
                        title={`Pratinjau Halaman Daftar Akun (/daftar) — ${settingsForm.data.register_title}`}
                        subtitle={settingsForm.data.register_subtitle}
                        topBorder="success"
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-[12.5px] font-semibold">
                                    {settingsForm.data.reg_full_name_label} *
                                </label>
                                <input
                                    type="text"
                                    placeholder={
                                        settingsForm.data.reg_full_name_placeholder || 'Sesuai Ijazah / Kartu Keluarga'
                                    }
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[12.5px] font-semibold">
                                    {settingsForm.data.reg_previous_school_label} *
                                </label>
                                <input
                                    type="text"
                                    placeholder={
                                        settingsForm.data.reg_previous_school_placeholder || 'Contoh: Nama SMP/MTs asal'
                                    }
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                />
                                {settingsForm.data.reg_previous_school_help && (
                                    <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                        {settingsForm.data.reg_previous_school_help}
                                    </p>
                                )}
                            </div>
                            <div>
                                <label className="mb-1 block text-[12.5px] font-semibold">
                                    {settingsForm.data.reg_phone_label} *
                                </label>
                                <NumericInput
                                    maxLength={15}
                                    value={previewWa}
                                    onChange={setPreviewWa}
                                    placeholder={settingsForm.data.reg_phone_placeholder || '081234567890'}
                                    className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                />
                                <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                    {settingsForm.data.register_phone_help}
                                </p>
                            </div>
                            {settingsForm.data.register_show_nisn && (
                                <div>
                                    <label className="mb-1 block text-[12.5px] font-semibold">
                                        {settingsForm.data.reg_nisn_label}{' '}
                                        {settingsForm.data.register_require_nisn ? '*' : '(Opsional)'}
                                    </label>
                                    <NumericInput
                                        exactLength={10}
                                        showCounter
                                        value={previewNisn}
                                        onChange={setPreviewNisn}
                                        placeholder={settingsForm.data.reg_nisn_placeholder || '10 digit angka'}
                                        className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                    />
                                    <p className="mt-1 mb-0 text-[11px] text-[var(--text-muted)]">
                                        {settingsForm.data.register_nisn_help}
                                    </p>
                                </div>
                            )}
                            {settingsForm.data.register_show_email && (
                                <div className="md:col-span-2">
                                    <label className="mb-1 block text-[12.5px] font-semibold">
                                        {settingsForm.data.register_email_label}{' '}
                                        {settingsForm.data.register_require_email ? '*' : '(Opsional)'}
                                    </label>
                                    <input
                                        type="email"
                                        placeholder={settingsForm.data.register_email_placeholder}
                                        className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                    />
                                </div>
                            )}
                        </div>
                    </AdmintyCard>

                    <AdmintyCard
                        title={`Pratinjau Formulir Portal (/portal) — ${settingsForm.data.form_title}`}
                        subtitle={settingsForm.data.form_subtitle}
                        topBorder="info"
                    >
                        <div className="space-y-6">
                            {settingsForm.data.form_intro_notice && (
                                <div className="rounded-[4px] border-l-4 border-[#01a9ac] bg-[#01a9ac]/8 px-4 py-3 text-[13px]">
                                    {settingsForm.data.form_intro_notice}
                                </div>
                            )}

                            <div>
                                <h3 className="mt-0 mb-3 border-b border-[var(--border-default)] pb-2 text-[14px] font-bold text-[var(--text-heading)]">
                                    {settingsForm.data.section_biodata_title}
                                </h3>
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
                                    <div className="md:col-span-3">
                                        <label className="mb-1 block text-[12.5px] font-semibold">
                                            {settingsForm.data.reg_full_name_label} *
                                        </label>
                                        <input
                                            type="text"
                                            placeholder={
                                                settingsForm.data.reg_full_name_placeholder || 'Nama sesuai ijazah'
                                            }
                                            className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                        />
                                    </div>
                                    <div className="md:col-span-3">
                                        <label className="mb-1 block text-[12.5px] font-semibold">
                                            {settingsForm.data.reg_nisn_label} *
                                        </label>
                                        <NumericInput
                                            exactLength={10}
                                            showCounter
                                            value={previewNisn}
                                            onChange={setPreviewNisn}
                                            placeholder={settingsForm.data.reg_nisn_placeholder || '10 digit NISN'}
                                            className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                        />
                                    </div>
                                    {byKey.get('nik')?.is_visible !== false && (
                                        <div className="md:col-span-2">
                                            <label className="mb-1 block text-[12.5px] font-semibold">
                                                {byKey.get('nik')?.label ?? 'NIK'}{' '}
                                                {byKey.get('nik')?.is_required ? '*' : ''}
                                            </label>
                                            <NumericInput
                                                exactLength={16}
                                                showCounter
                                                value={previewNik}
                                                onChange={setPreviewNik}
                                                placeholder={byKey.get('nik')?.placeholder ?? '16 digit NIK'}
                                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                            />
                                        </div>
                                    )}
                                    <div className="md:col-span-2">
                                        <label className="mb-1 block text-[12.5px] font-semibold">
                                            {byKey.get('birth_date')?.label ?? 'Tanggal Lahir'}
                                        </label>
                                        <DateInput value={previewDate} onChange={setPreviewDate} />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="mb-1 block text-[12.5px] font-semibold">
                                            {settingsForm.data.reg_phone_label} *
                                        </label>
                                        <NumericInput
                                            maxLength={15}
                                            value={previewWa}
                                            onChange={setPreviewWa}
                                            placeholder={settingsForm.data.reg_phone_placeholder || '08xxxxxxxxxx'}
                                            className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="mt-0 mb-3 border-b border-[var(--border-default)] pb-2 text-[14px] font-bold text-[var(--text-heading)]">
                                    {settingsForm.data.section_asal_sekolah_title}
                                </h3>
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
                                    <div className="md:col-span-4">
                                        <label className="mb-1 block text-[12.5px] font-semibold">
                                            {settingsForm.data.reg_previous_school_label} *
                                        </label>
                                        <input
                                            type="text"
                                            placeholder={
                                                settingsForm.data.reg_previous_school_placeholder ||
                                                'Contoh: Nama SMP/MTs asal'
                                            }
                                            className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                        />
                                    </div>
                                    {byKey.get('previous_school_npsn')?.is_visible !== false && (
                                        <div className="md:col-span-2">
                                            <label className="mb-1 block text-[12.5px] font-semibold">
                                                {byKey.get('previous_school_npsn')?.label ?? 'NPSN Sekolah Asal'}
                                            </label>
                                            <NumericInput
                                                exactLength={8}
                                                showCounter
                                                value={previewNpsn}
                                                onChange={setPreviewNpsn}
                                                placeholder={
                                                    byKey.get('previous_school_npsn')?.placeholder ?? '8 digit angka'
                                                }
                                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>

                            {customFieldCount > 0 && (
                                <div>
                                    <h3 className="mt-0 mb-3 border-b border-[var(--border-default)] pb-2 text-[14px] font-bold text-[var(--text-heading)]">
                                        {settingsForm.data.section_tambahan_title} (Field Kustom Aktif)
                                    </h3>
                                    <DynamicCustomFields
                                        fields={fields}
                                        values={previewValues}
                                        onChange={(k, v) => setPreviewValues((prev) => ({ ...prev, [k]: v }))}
                                    />
                                </div>
                            )}

                            <div className="flex items-start gap-2.5 rounded-[4px] border border-[#0ac282]/35 bg-[#0ac282]/8 p-3.5 text-[12.5px]">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0ac282]" />
                                <span>{settingsForm.data.declaration_text}</span>
                            </div>
                        </div>
                    </AdmintyCard>
                </div>
            )}

            {/* TAB 4: Print Form, Kop Surat & Logo Customization */}
            {mainTab === 'print' && (
                <div className="space-y-6">
                    <form onSubmit={handleSavePrintSettings} noValidate className="space-y-6">
                        <AdmintyCard
                            title="Pengaturan Kop Surat, Logo & Kertas Cetak Formulir"
                            subtitle="Berlaku seragam untuk Cetak Langsung maupun Simpan PDF (Formulir Terisi & Formulir Kosongan)."
                            topBorder="primary"
                        >
                            <div className="space-y-5">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                    <div>
                                        <label className="mb-1 block text-[12.5px] font-semibold">Mode Kop Surat</label>
                                        <CustomSelect
                                            value={printForm.data.kop_mode}
                                            onChange={(val) => printForm.setData('kop_mode', val)}
                                            options={[
                                                { value: 'standard', label: 'Kop Resmi Terstruktur (Logo + Teks)' },
                                                { value: 'image', label: 'Gambar Kop Surat Utuh (Full Width)' },
                                                { value: 'minimal', label: 'Header Ringkas (Hemat Tinta)' },
                                            ]}
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[12.5px] font-semibold">Ukuran Kertas</label>
                                        <CustomSelect
                                            value={printForm.data.paper_size}
                                            onChange={(val) => printForm.setData('paper_size', val)}
                                            options={[
                                                { value: 'a4', label: 'A4 (210 × 297 mm)' },
                                                { value: 'f4', label: 'F4 / Folio (215 × 330 mm)' },
                                            ]}
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[12.5px] font-semibold">
                                            Kepadatan Tata Letak
                                        </label>
                                        <CustomSelect
                                            value={printForm.data.layout_density}
                                            onChange={(val) => printForm.setData('layout_density', val)}
                                            options={[
                                                { value: 'compact', label: 'Hemat Kertas (Target 1 Lembar)' },
                                                { value: 'standard', label: 'Standar (Lebih Lega)' },
                                            ]}
                                        />
                                    </div>
                                </div>

                                {printForm.data.kop_mode === 'standard' && (
                                    <div className="space-y-4 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)]/50 p-4">
                                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Perataan Teks Kop
                                                </label>
                                                <CustomSelect
                                                    value={printForm.data.kop_align}
                                                    onChange={(val) => printForm.setData('kop_align', val)}
                                                    options={[
                                                        { value: 'center', label: 'Rata Tengah (Standar Dinas)' },
                                                        { value: 'left', label: 'Rata Kiri' },
                                                    ]}
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Garis Pembatas Kop
                                                </label>
                                                <CustomSelect
                                                    value={printForm.data.kop_divider_style}
                                                    onChange={(val) => printForm.setData('kop_divider_style', val)}
                                                    options={[
                                                        { value: 'double', label: 'Garis Ganda Resmi' },
                                                        { value: 'single', label: 'Garis Tunggal Tipis' },
                                                        { value: 'accent', label: 'Garis Aksen Teal' },
                                                    ]}
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Ukuran Logo Kop ({printForm.data.kop_logo_size_px}px)
                                                </label>
                                                <input
                                                    type="range"
                                                    min={42}
                                                    max={72}
                                                    value={printForm.data.kop_logo_size_px}
                                                    onChange={(e) =>
                                                        printForm.setData('kop_logo_size_px', Number(e.target.value))
                                                    }
                                                    className="mt-2 w-full accent-[#01a9ac]"
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                            {(['kop_left', 'kop_right'] as const).map((slot) => {
                                                const isLeft = slot === 'kop_left';
                                                const srcValue = isLeft
                                                    ? printForm.data.kop_left_logo_source
                                                    : printForm.data.kop_right_logo_source;
                                                const customUrl = isLeft
                                                    ? printFormConfig.kop_left_custom_url
                                                    : printFormConfig.kop_right_custom_url;
                                                const busy = uploadingPrintSlot === slot;
                                                return (
                                                    <div
                                                        key={slot}
                                                        className="space-y-2 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3"
                                                    >
                                                        <label className="block text-[12px] font-bold">
                                                            {isLeft ? 'Logo Kiri Kop' : 'Logo Kanan Kop (Opsional)'}
                                                        </label>
                                                        <CustomSelect
                                                            value={srcValue}
                                                            onChange={(val) =>
                                                                printForm.setData(
                                                                    isLeft
                                                                        ? 'kop_left_logo_source'
                                                                        : 'kop_right_logo_source',
                                                                    val,
                                                                )
                                                            }
                                                            options={[
                                                                { value: 'none', label: 'Tanpa Logo' },
                                                                { value: 'school', label: 'Gunakan Logo Sekolah' },
                                                                { value: 'app', label: 'Gunakan Logo Aplikasi SPMB' },
                                                                ...(customUrl
                                                                    ? [
                                                                          {
                                                                              value: 'custom',
                                                                              label: 'Gunakan Logo Khusus Unggahan',
                                                                          },
                                                                      ]
                                                                    : []),
                                                            ]}
                                                        />
                                                        <div className="flex flex-wrap items-center gap-2 pt-1">
                                                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#404E67] px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:opacity-90">
                                                                <Upload className="h-3.5 w-3.5" />
                                                                <span>
                                                                    {busy ? 'Mengunggah...' : 'Unggah Logo Khusus'}
                                                                </span>
                                                                <input
                                                                    type="file"
                                                                    accept="image/png,image/jpeg,image/webp"
                                                                    disabled={busy}
                                                                    onChange={(e) => handleUploadPrintAsset(slot, e)}
                                                                    className="hidden"
                                                                />
                                                            </label>
                                                            {customUrl && (
                                                                <>
                                                                    <img
                                                                        src={customUrl}
                                                                        alt="Logo khusus"
                                                                        className="h-8 w-8 rounded border border-[var(--border-default)] bg-white object-contain p-0.5"
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDeletePrintAsset(slot)}
                                                                        className="cursor-pointer rounded-[2px] border border-[#fe5d70] px-2 py-1 text-[11px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                                    >
                                                                        Hapus
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Baris 1 (Instansi / Yayasan / Dinas)
                                                </label>
                                                <input
                                                    type="text"
                                                    value={printForm.data.kop_line_1}
                                                    onChange={(e) => printForm.setData('kop_line_1', e.target.value)}
                                                    placeholder="Contoh: YAYASAN PENDIDIKAN / DINAS PENDIDIKAN"
                                                    className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px]"
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Baris 2 (Nama Sekolah — kosong = otomatis)
                                                </label>
                                                <input
                                                    type="text"
                                                    value={printForm.data.kop_line_2}
                                                    onChange={(e) => printForm.setData('kop_line_2', e.target.value)}
                                                    placeholder={blankFormPreview.school_name}
                                                    className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px]"
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Baris 3 (Akreditasi / NPSN / NSM)
                                                </label>
                                                <input
                                                    type="text"
                                                    value={printForm.data.kop_line_3}
                                                    onChange={(e) => printForm.setData('kop_line_3', e.target.value)}
                                                    placeholder={`Terakreditasi · NPSN ${blankFormPreview.school_npsn}`}
                                                    className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px]"
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-[12px] font-semibold">
                                                    Baris 4 (Alamat / Telp / Email / Web)
                                                </label>
                                                <input
                                                    type="text"
                                                    value={printForm.data.kop_line_4}
                                                    onChange={(e) => printForm.setData('kop_line_4', e.target.value)}
                                                    placeholder="Kosongkan untuk memakai alamat & kontak sekolah"
                                                    className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px]"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {printForm.data.kop_mode === 'image' && (
                                    <div className="space-y-3 rounded-[4px] border border-dashed border-[var(--border-input)] bg-[var(--surface-canvas)]/50 p-4">
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div>
                                                <div className="text-[13px] font-bold">
                                                    Gambar Kop Surat Utuh (PNG / JPG / WEBP, maks 3 MB)
                                                </div>
                                                <div className="text-[12px] text-[var(--text-muted)]">
                                                    Rekomendasi rasio lebar landscape (mis. 2100 × 380 px) berlatar
                                                    putih.
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#018e91]">
                                                    <Upload className="h-3.5 w-3.5" />
                                                    <span>
                                                        {uploadingPrintSlot === 'kop_banner'
                                                            ? 'Mengunggah...'
                                                            : 'Unggah Gambar Kop'}
                                                    </span>
                                                    <input
                                                        type="file"
                                                        accept="image/png,image/jpeg,image/webp"
                                                        disabled={uploadingPrintSlot === 'kop_banner'}
                                                        onChange={(e) => handleUploadPrintAsset('kop_banner', e)}
                                                        className="hidden"
                                                    />
                                                </label>
                                                {printFormConfig.kop_banner_url && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeletePrintAsset('kop_banner')}
                                                        className="cursor-pointer rounded-[2px] border border-[#fe5d70] px-2.5 py-2 text-[12px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                                    >
                                                        Hapus
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        {printFormConfig.kop_banner_url && (
                                            <img
                                                src={printFormConfig.kop_banner_url}
                                                alt="Pratinjau kop surat utuh"
                                                style={{ maxHeight: `${printForm.data.kop_banner_height_px}px` }}
                                                className="mx-auto block rounded border border-[var(--border-default)] bg-white object-contain p-1"
                                            />
                                        )}
                                        <div className="max-w-xs">
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                Tinggi Maks. Gambar Kop ({printForm.data.kop_banner_height_px}px)
                                            </label>
                                            <input
                                                type="range"
                                                min={60}
                                                max={130}
                                                value={printForm.data.kop_banner_height_px}
                                                onChange={(e) =>
                                                    printForm.setData('kop_banner_height_px', Number(e.target.value))
                                                }
                                                className="w-full accent-[#01a9ac]"
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <div>
                                        <label className="mb-1 block text-[12.5px] font-semibold">
                                            Judul Formulir Cetak
                                        </label>
                                        <input
                                            type="text"
                                            value={printForm.data.print_form_title}
                                            onChange={(e) => printForm.setData('print_form_title', e.target.value)}
                                            className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px]"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[12.5px] font-semibold">
                                            Subjudul Cetak (Opsional)
                                        </label>
                                        <input
                                            type="text"
                                            value={printForm.data.print_form_subtitle}
                                            onChange={(e) => printForm.setData('print_form_subtitle', e.target.value)}
                                            placeholder="Isi dengan huruf kapital / jelas terbaca"
                                            className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px]"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                    {[
                                        { key: 'show_photo_box' as const, label: 'Tampilkan Kotak Pas Foto 3×4' },
                                        { key: 'show_qr_code' as const, label: 'Tampilkan Kode QR (Formulir Terisi)' },
                                        {
                                            key: 'show_document_checklist' as const,
                                            label: 'Tampilkan Ceklis Berkas (2 Kolom)',
                                        },
                                        { key: 'show_declaration' as const, label: 'Tampilkan Pernyataan Pendaftar' },
                                        { key: 'show_signature_block' as const, label: 'Tampilkan Blok Tanda Tangan' },
                                        {
                                            key: 'allow_public_blank_form' as const,
                                            label: 'Izinkan Unduh Formulir Kosongan di Portal Publik',
                                        },
                                    ].map((opt) => (
                                        <ToggleRow
                                            key={opt.key}
                                            size="sm"
                                            checked={printForm.data[opt.key]}
                                            onChange={(val) => printForm.setData(opt.key, val)}
                                            label={<span className="text-[12.5px] font-semibold">{opt.label}</span>}
                                            className="rounded-[4px] border border-[var(--border-default)] p-2.5"
                                        />
                                    ))}
                                </div>

                                {printForm.data.show_signature_block && (
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">
                                                Kolom Tanda Tangan
                                            </label>
                                            <CustomSelect
                                                value={String(printForm.data.signature_columns)}
                                                onChange={(val) => printForm.setData('signature_columns', Number(val))}
                                                options={[
                                                    { value: '3', label: '3 Kolom (Ortu, Siswa, Panitia)' },
                                                    { value: '2', label: '2 Kolom (Siswa & Panitia)' },
                                                ]}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">Kota TTD</label>
                                            <input
                                                type="text"
                                                value={printForm.data.signature_city}
                                                onChange={(e) => printForm.setData('signature_city', e.target.value)}
                                                placeholder="Kosong = titik-titik"
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px]"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">Label Kiri</label>
                                            <input
                                                type="text"
                                                value={printForm.data.signature_left_label}
                                                onChange={(e) =>
                                                    printForm.setData('signature_left_label', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px]"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">Label Tengah</label>
                                            <input
                                                type="text"
                                                disabled={printForm.data.signature_columns === 2}
                                                value={printForm.data.signature_center_label}
                                                onChange={(e) =>
                                                    printForm.setData('signature_center_label', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px] disabled:opacity-50"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-semibold">Label Kanan</label>
                                            <input
                                                type="text"
                                                value={printForm.data.signature_right_label}
                                                onChange={(e) =>
                                                    printForm.setData('signature_right_label', e.target.value)
                                                }
                                                className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px]"
                                            />
                                        </div>
                                    </div>
                                )}

                                <div>
                                    <label className="mb-1 block text-[12.5px] font-semibold">
                                        Catatan Kaki Halaman Cetak (Opsional)
                                    </label>
                                    <input
                                        type="text"
                                        value={printForm.data.footer_note}
                                        onChange={(e) => printForm.setData('footer_note', e.target.value)}
                                        placeholder="Contoh: Serahkan formulir ini bersama berkas persyaratan ke loket Panitia SPMB."
                                        className="min-h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px]"
                                    />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
                                    <div className="flex flex-wrap gap-2">
                                        <a
                                            href="/admin/form-fields/blank-form-print"
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-[#01a9ac] px-3.5 py-2 text-[12.5px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                        >
                                            <Printer className="h-4 w-4" />
                                            <span>Cetak Formulir Kosongan</span>
                                        </a>
                                        <a
                                            href="/admin/form-fields/blank-form.pdf?download=1"
                                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] bg-[#404E67] px-3.5 py-2 text-[12.5px] font-semibold text-white hover:opacity-90"
                                        >
                                            <Download className="h-4 w-4" />
                                            <span>Simpan PDF Kosongan</span>
                                        </a>
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={printForm.processing}
                                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[2px] bg-[#0ac282] px-5 py-2 text-[13px] font-bold text-white hover:opacity-90 disabled:opacity-60"
                                    >
                                        <Save className="h-4 w-4" />
                                        <span>
                                            {printForm.processing
                                                ? 'Menyimpan...'
                                                : 'Simpan Pengaturan Cetak, Kop & Logo'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </AdmintyCard>
                    </form>

                    <AdmintyCard
                        title="Pratinjau Langsung Lembar Formulir Kosongan"
                        subtitle="Tampilan ringkas kertas cetak putih bersih (simpan pengaturan terlebih dahulu sebelum mengunduh PDF)."
                        topBorder="info"
                    >
                        <div className="overflow-x-auto rounded-lg bg-[#e2e8f0] p-3 sm:p-5">
                            <PrintableRegistrationForm
                                sheet={blankFormPreview}
                                overrideConfig={livePrintConfig}
                                preview
                            />
                        </div>
                    </AdmintyCard>
                </div>
            )}

            {/* Modal Tambah / Edit Field Detail */}
            <AppModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? `Edit Field: ${editing.label}` : 'Tambah Field Formulir Kustom'}
                subtitle={
                    editing?.is_locked
                        ? 'Field inti sistem: label, placeholder, petunjuk, lebar kolom, dan urutan dapat dikustomisasi.'
                        : editing?.is_system
                          ? 'Field bawaan sistem: dapat diatur visibilitas, sifat wajib, label, lebar kolom, dan urutan.'
                          : 'Field kustom tampil otomatis di Portal Calon Murid dan Input Manual Panitia.'
                }
                size="lg"
            >
                <form onSubmit={handleFieldSubmit} noValidate className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Bagian Formulir</label>
                            <CustomSelect
                                disabled={Boolean(editing?.is_system)}
                                value={fieldForm.data.section}
                                onChange={(val) => fieldForm.setData('section', val)}
                                options={[
                                    { value: 'biodata', label: 'Biodata Siswa' },
                                    { value: 'asal_sekolah', label: 'Asal Sekolah' },
                                    { value: 'orang_tua', label: 'Data Orang Tua / Wali' },
                                    { value: 'tambahan', label: 'Data Tambahan' },
                                ]}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Tipe Input</label>
                            <CustomSelect
                                disabled={Boolean(editing?.is_system)}
                                value={fieldForm.data.field_type}
                                onChange={(val) => fieldForm.setData('field_type', val)}
                                options={Object.entries(FIELD_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Lebar Kolom</label>
                            <CustomSelect
                                value={fieldForm.data.column_width}
                                onChange={(val) => fieldForm.setData('column_width', val)}
                                options={[
                                    { value: 'third', label: '1/3 Lebar (Ringkas)' },
                                    { value: 'half', label: '1/2 Lebar (Standar)' },
                                    { value: 'full', label: 'Lebar Penuh (1 Baris)' },
                                ]}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Label Pertanyaan *</label>
                            <input
                                type="text"
                                required
                                value={fieldForm.data.label}
                                onChange={(e) => fieldForm.setData('label', e.target.value)}
                                placeholder="Contoh: Nomor Kartu KIP / PKH"
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">
                                Kode Field {editing ? '(tetap)' : '(opsional)'}
                            </label>
                            <input
                                type="text"
                                disabled={Boolean(editing)}
                                value={fieldForm.data.field_key}
                                onChange={(e) => fieldForm.setData('field_key', e.target.value)}
                                placeholder="otomatis_dari_label"
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 font-mono text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Placeholder</label>
                            <input
                                type="text"
                                value={fieldForm.data.placeholder}
                                onChange={(e) => fieldForm.setData('placeholder', e.target.value)}
                                placeholder="Contoh isian..."
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Urutan Tampil</label>
                            <NumericInput
                                maxLength={5}
                                value={String(fieldForm.data.sort_order)}
                                onChange={(val) => fieldForm.setData('sort_order', Number(val || 0))}
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-semibold">Nilai Bawaan (Opsional)</label>
                            <input
                                type="text"
                                value={fieldForm.data.default_value}
                                onChange={(e) => fieldForm.setData('default_value', e.target.value)}
                                placeholder="Nilai awal otomatis"
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                    </div>

                    {!editing?.is_system &&
                        (fieldForm.data.field_type === 'text' ||
                            fieldForm.data.field_type === 'textarea' ||
                            fieldForm.data.field_type === 'digits') && (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-[13px] font-semibold">
                                        Panjang Minimum (Digit / Karakter)
                                    </label>
                                    <NumericInput
                                        maxLength={4}
                                        value={String(fieldForm.data.min_length)}
                                        onChange={(val) => fieldForm.setData('min_length', val)}
                                        placeholder="Opsional (mis. 6)"
                                        className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[13px] font-semibold">
                                        Panjang Maksimum (Digit / Karakter)
                                    </label>
                                    <NumericInput
                                        maxLength={4}
                                        value={String(fieldForm.data.max_length)}
                                        onChange={(val) => fieldForm.setData('max_length', val)}
                                        placeholder="Opsional (mis. 16)"
                                        className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>
                            </div>
                        )}

                    <div>
                        <label className="mb-1 block text-[13px] font-semibold">Teks Bantuan / Petunjuk</label>
                        <input
                            type="text"
                            value={fieldForm.data.help_text}
                            onChange={(e) => fieldForm.setData('help_text', e.target.value)}
                            placeholder="Penjelasan singkat di bawah kolom input..."
                            className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac]"
                        />
                    </div>

                    {/* Visual Option Builder for Select / Radio */}
                    {!editing?.is_system &&
                        (fieldForm.data.field_type === 'select' || fieldForm.data.field_type === 'radio') && (
                            <div className="space-y-2.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                                <div className="flex items-center justify-between">
                                    <label className="text-[13px] font-bold text-[var(--text-heading)]">
                                        Daftar Opsi Pilihan *
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setOptionRows((prev) => [...prev, { value: '', label: '' }])}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] bg-[#01a9ac] px-2.5 py-1 text-[11.5px] font-semibold text-white"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        <span>Tambah Opsi</span>
                                    </button>
                                </div>
                                <div className="space-y-2">
                                    {optionRows.map((opt, idx) => (
                                        <div key={idx} className="flex items-center gap-2">
                                            <input
                                                type="text"
                                                value={opt.label}
                                                onChange={(e) =>
                                                    setOptionRows((prev) =>
                                                        prev.map((row, i) =>
                                                            i === idx ? { ...row, label: e.target.value } : row,
                                                        ),
                                                    )
                                                }
                                                placeholder={`Label pilihan #${idx + 1} (mis. Ukuran L)`}
                                                className="min-h-[36px] flex-1 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#01a9ac]"
                                            />
                                            <input
                                                type="text"
                                                value={opt.value}
                                                onChange={(e) =>
                                                    setOptionRows((prev) =>
                                                        prev.map((row, i) =>
                                                            i === idx ? { ...row, value: e.target.value } : row,
                                                        ),
                                                    )
                                                }
                                                placeholder="Kode (opsional)"
                                                className="min-h-[36px] w-32 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-card)] px-2.5 py-1.5 font-mono text-[12px] outline-none focus:border-[#01a9ac]"
                                            />
                                            <button
                                                type="button"
                                                disabled={optionRows.length <= 1}
                                                onClick={() =>
                                                    setOptionRows((prev) => prev.filter((_, i) => i !== idx))
                                                }
                                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[#fe5d70]/50 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white disabled:opacity-35"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                    {!editing?.is_locked && (
                        <div className="flex flex-col gap-3 border-t border-[var(--border-default)] pt-3 sm:flex-row sm:flex-wrap sm:gap-6">
                            <ToggleRow
                                checked={fieldForm.data.is_visible}
                                onChange={(val) => fieldForm.setData('is_visible', val)}
                                variant="success"
                                label={<span className="text-[13px] font-semibold">Tampilkan di Formulir</span>}
                                className="sm:w-auto"
                            />
                            <ToggleRow
                                disabled={!fieldForm.data.is_visible}
                                checked={fieldForm.data.is_visible && fieldForm.data.is_required}
                                onChange={(val) => fieldForm.setData('is_required', val)}
                                variant="danger"
                                label={<span className="text-[13px] font-semibold">Wajib Diisi</span>}
                                className="sm:w-auto"
                            />
                        </div>
                    )}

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
                            className="cursor-pointer rounded-[2px] bg-[#01a9ac] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#018e91]"
                        >
                            Simpan Field
                        </button>
                    </div>
                </form>
            </AppModal>
        </>
    );
}
