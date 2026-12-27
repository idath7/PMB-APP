import { Plus, Star, Trash2, Wand2 } from 'lucide-react';
import { CustomSelect } from '../ui/CustomSelect';
import { ToggleRow } from '../ui/ToggleSwitch';
import type { PortalFeaturedProgramItem, PortalSpotlightPeriod } from '../../types/spmb';

interface WaveSummary {
    id: number;
    code: string;
    name: string;
    registration_start_date: string;
    registration_end_date: string;
    status: string;
}

export interface PortalSpotlightCmsValues {
    show_spotlight_info_section: boolean;
    spotlight_flow_title: string;
    spotlight_flow_steps: string[];
    spotlight_notes_title: string;
    spotlight_notes_items: string[];
    spotlight_periods_title: string;
    spotlight_periods: PortalSpotlightPeriod[];
    show_featured_programs_section: boolean;
    featured_programs_title: string;
    featured_programs_subtitle: string;
    featured_programs: PortalFeaturedProgramItem[];
}

interface PortalSpotlightCmsTabProps {
    values: PortalSpotlightCmsValues;
    waves: WaveSummary[];
    formatDateRange: (start: string, end: string, long?: boolean, fallback?: string) => string;
    onChange: <K extends keyof PortalSpotlightCmsValues>(key: K, value: PortalSpotlightCmsValues[K]) => void;
}

const MARKER_COLOR_OPTIONS = [
    { value: 'emerald', label: 'Hijau Emerald' },
    { value: 'amber', label: 'Kuning / Amber' },
    { value: 'teal', label: 'Teal' },
    { value: 'orange', label: 'Oranye' },
    { value: 'slate', label: 'Abu-Abu Netral' },
];

const BADGE_TONE_OPTIONS = [
    { value: 'pink', label: 'Merah Muda Lembut' },
    { value: 'orange', label: 'Oranye Lembut' },
    { value: 'emerald', label: 'Hijau Lembut' },
    { value: 'teal', label: 'Teal Lembut' },
    { value: 'amber', label: 'Kuning Lembut' },
    { value: 'slate', label: 'Abu-Abu Netral' },
];

export function PortalSpotlightCmsTab({ values, waves, formatDateRange, onChange }: PortalSpotlightCmsTabProps) {
    function handleSyncPeriodsFromWaves() {
        if (waves.length === 0) return;
        const colors = ['emerald', 'amber', 'slate', 'teal', 'orange'];
        const tones = ['pink', 'orange', 'emerald', 'teal', 'slate'];
        const synced: PortalSpotlightPeriod[] = waves.slice(0, 6).map((w, idx) => ({
            title: w.name,
            date_range: formatDateRange(w.registration_start_date, w.registration_end_date, true),
            badge_text: idx === 0 && w.status === 'open' ? 'Sedang Dibuka' : '',
            badge_tone: tones[idx % tones.length],
            marker_color: colors[idx % colors.length],
        }));
        onChange('spotlight_periods', synced);
    }

    return (
        <div className="space-y-6">
            {/* Section 1: Dual Spotlight Band (Alur Pendaftaran + Materi Observasi + Periode Pendaftaran) */}
            <div className="space-y-5 rounded-[5px] border border-[var(--border-default)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-3.5">
                    <ToggleRow
                        checked={values.show_spotlight_info_section}
                        onChange={(val) => onChange('show_spotlight_info_section', val)}
                        variant="success"
                        label={
                            <span className="text-[14.5px] font-bold text-[var(--text-heading)]">
                                Tampilkan Blok Alur & Periode Pendaftaran
                            </span>
                        }
                        className="flex-1"
                    />
                </div>

                {/* Left Card Editor: Alur Pendaftaran & Materi Observasi */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <div className="space-y-4 rounded-[5px] border border-[#01a9ac]/35 bg-[#01a9ac]/[0.05] p-4">
                        <div>
                            <label className="mb-1 block text-[12.5px] font-semibold">
                                Judul Kartu Kiri (Alur Pendaftaran)
                            </label>
                            <input
                                type="text"
                                value={values.spotlight_flow_title}
                                onChange={(e) => onChange('spotlight_flow_title', e.target.value)}
                                placeholder="Alur Pendaftaran"
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] font-semibold"
                            />
                        </div>

                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12.5px] font-bold text-[var(--text-heading)]">
                                    Langkah Alur ({values.spotlight_flow_steps.length} / 8)
                                </span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        onChange('spotlight_flow_steps', [...values.spotlight_flow_steps, ''])
                                    }
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#01a9ac] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-[#018e91]"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Tambah</span>
                                </button>
                            </div>

                            {values.spotlight_flow_steps.map((step, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#005e4a] text-[11px] font-extrabold text-white">
                                        {String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <input
                                        type="text"
                                        value={step}
                                        onChange={(e) => {
                                            const copy = [...values.spotlight_flow_steps];
                                            copy[idx] = e.target.value;
                                            onChange('spotlight_flow_steps', copy);
                                        }}
                                        placeholder="Contoh: Pendaftaran Online/Offline"
                                        className="min-w-0 flex-1 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px]"
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            onChange(
                                                'spotlight_flow_steps',
                                                values.spotlight_flow_steps.filter((_, i) => i !== idx),
                                            )
                                        }
                                        className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1.5 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            ))}
                        </div>

                        <div className="space-y-2.5 border-t border-[#01a9ac]/25 pt-4">
                            <div>
                                <label className="mb-1 block text-[12.5px] font-semibold">
                                    Judul Kotak Catatan / Materi
                                </label>
                                <input
                                    type="text"
                                    value={values.spotlight_notes_title}
                                    onChange={(e) => onChange('spotlight_notes_title', e.target.value)}
                                    placeholder="Materi Observasi:"
                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px] font-semibold"
                                />
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-bold text-[var(--text-muted)]">
                                    Poin Materi / Catatan ({values.spotlight_notes_items.length} / 10)
                                </span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        onChange('spotlight_notes_items', [...values.spotlight_notes_items, ''])
                                    }
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#0ac282] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:opacity-90"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Tambah Poin</span>
                                </button>
                            </div>

                            {values.spotlight_notes_items.map((note, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={note}
                                        onChange={(e) => {
                                            const copy = [...values.spotlight_notes_items];
                                            copy[idx] = e.target.value;
                                            onChange('spotlight_notes_items', copy);
                                        }}
                                        placeholder="Contoh: Kemampuan Bacaan & Hafalan Qur'an"
                                        className="min-w-0 flex-1 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px]"
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            onChange(
                                                'spotlight_notes_items',
                                                values.spotlight_notes_items.filter((_, i) => i !== idx),
                                            )
                                        }
                                        className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1.5 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Right Card Editor: Periode Pendaftaran */}
                    <div className="space-y-4 rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-canvas)]/50 p-4">
                        <div className="flex flex-wrap items-end justify-between gap-2">
                            <div className="min-w-[180px] flex-1">
                                <label className="mb-1 block text-[12.5px] font-semibold">
                                    Judul Kartu Kanan (Periode Pendaftaran)
                                </label>
                                <input
                                    type="text"
                                    value={values.spotlight_periods_title}
                                    onChange={(e) => onChange('spotlight_periods_title', e.target.value)}
                                    placeholder="Periode Pendaftaran"
                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] font-semibold"
                                />
                            </div>

                            {waves.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleSyncPeriodsFromWaves}
                                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac] hover:text-white"
                                >
                                    <Wand2 className="h-3.5 w-3.5" />
                                    <span>Ambil dari Gelombang</span>
                                </button>
                            )}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-bold text-[var(--text-heading)]">
                                Daftar Periode / Gelombang ({values.spotlight_periods.length} / 8)
                            </span>
                            <button
                                type="button"
                                onClick={() =>
                                    onChange('spotlight_periods', [
                                        ...values.spotlight_periods,
                                        {
                                            title: '',
                                            date_range: '',
                                            badge_text: '',
                                            badge_tone: 'pink',
                                            marker_color: 'emerald',
                                        },
                                    ])
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#0ac282] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Tambah Periode</span>
                            </button>
                        </div>

                        <div className="space-y-3">
                            {values.spotlight_periods.map((period, idx) => (
                                <div
                                    key={idx}
                                    className="space-y-2.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3.5"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11.5px] font-bold text-[#01a9ac]">
                                            Periode #{idx + 1}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                onChange(
                                                    'spotlight_periods',
                                                    values.spotlight_periods.filter((_, i) => i !== idx),
                                                )
                                            }
                                            className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                        <input
                                            type="text"
                                            value={period.title}
                                            onChange={(e) => {
                                                const copy = [...values.spotlight_periods];
                                                copy[idx] = { ...period, title: e.target.value };
                                                onChange('spotlight_periods', copy);
                                            }}
                                            placeholder="Gelombang 1"
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px] font-semibold"
                                        />
                                        <input
                                            type="text"
                                            value={period.date_range}
                                            onChange={(e) => {
                                                const copy = [...values.spotlight_periods];
                                                copy[idx] = { ...period, date_range: e.target.value };
                                                onChange('spotlight_periods', copy);
                                            }}
                                            placeholder="15 Desember – 31 Maret 2026"
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px]"
                                        />
                                        <input
                                            type="text"
                                            value={period.badge_text ?? ''}
                                            onChange={(e) => {
                                                const copy = [...values.spotlight_periods];
                                                copy[idx] = { ...period, badge_text: e.target.value };
                                                onChange('spotlight_periods', copy);
                                            }}
                                            placeholder="Label promo (opsional, mis. Hemat 5 Juta Rupiah!)"
                                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[12.5px] sm:col-span-2"
                                        />
                                        <div>
                                            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                                                Warna Garis Penanda
                                            </label>
                                            <CustomSelect
                                                value={period.marker_color || 'emerald'}
                                                onChange={(val) => {
                                                    const copy = [...values.spotlight_periods];
                                                    copy[idx] = { ...period, marker_color: val };
                                                    onChange('spotlight_periods', copy);
                                                }}
                                                options={MARKER_COLOR_OPTIONS}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                                                Warna Lencana Promo
                                            </label>
                                            <CustomSelect
                                                value={period.badge_tone || 'pink'}
                                                onChange={(val) => {
                                                    const copy = [...values.spotlight_periods];
                                                    copy[idx] = { ...period, badge_tone: val };
                                                    onChange('spotlight_periods', copy);
                                                }}
                                                options={BADGE_TONE_OPTIONS}
                                            />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Section 2: Program Unggulan */}
            <div className="space-y-4 rounded-[5px] border border-[var(--border-default)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-3.5">
                    <ToggleRow
                        checked={values.show_featured_programs_section}
                        onChange={(val) => onChange('show_featured_programs_section', val)}
                        variant="success"
                        label={
                            <span className="inline-flex items-center gap-2.5 text-[14.5px] font-bold text-[var(--text-heading)]">
                                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#01a9ac]/15 text-[#01a9ac]">
                                    <Star className="h-4 w-4 fill-current" />
                                </span>
                                <span>Tampilkan Kartu Program Unggulan</span>
                            </span>
                        }
                        className="flex-1"
                    />
                    <button
                        type="button"
                        onClick={() =>
                            onChange('featured_programs', [...values.featured_programs, { title: '', description: '' }])
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Tambah Program</span>
                    </button>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                        <label className="mb-1 block text-[12.5px] font-semibold">Judul Kartu</label>
                        <input
                            type="text"
                            value={values.featured_programs_title}
                            onChange={(e) => onChange('featured_programs_title', e.target.value)}
                            placeholder="Program Unggulan"
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] font-semibold"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-[12.5px] font-semibold">Subjudul (Opsional)</label>
                        <input
                            type="text"
                            value={values.featured_programs_subtitle}
                            onChange={(e) => onChange('featured_programs_subtitle', e.target.value)}
                            placeholder="Keterangan singkat program unggulan sekolah..."
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px]"
                        />
                    </div>
                </div>

                <div className="space-y-2.5">
                    {values.featured_programs.map((program, idx) => (
                        <div
                            key={idx}
                            className="grid grid-cols-1 items-center gap-2.5 rounded-[4px] border border-[var(--border-default)] p-3 sm:grid-cols-12"
                        >
                            <div className="flex items-center gap-2.5 sm:col-span-5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ecfdf5] text-[12.5px] font-extrabold text-[#047857]">
                                    {idx + 1}
                                </span>
                                <input
                                    type="text"
                                    value={program.title}
                                    onChange={(e) => {
                                        const copy = [...values.featured_programs];
                                        copy[idx] = { ...program, title: e.target.value };
                                        onChange('featured_programs', copy);
                                    }}
                                    placeholder="Nama program (mis. Tahfidzul Qur'an)"
                                    className="min-w-0 flex-1 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px] font-semibold"
                                />
                            </div>
                            <div className="sm:col-span-6">
                                <input
                                    type="text"
                                    value={program.description ?? ''}
                                    onChange={(e) => {
                                        const copy = [...values.featured_programs];
                                        copy[idx] = { ...program, description: e.target.value };
                                        onChange('featured_programs', copy);
                                    }}
                                    placeholder="Deskripsi singkat (opsional)"
                                    className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1.5 text-[13px]"
                                />
                            </div>
                            <div className="flex justify-end sm:col-span-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        onChange(
                                            'featured_programs',
                                            values.featured_programs.filter((_, i) => i !== idx),
                                        )
                                    }
                                    className="cursor-pointer rounded-[2px] border border-[#fe5d70] p-1.5 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
