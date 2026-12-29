import { ArrowRight, Check, LayoutTemplate, Pencil, Plus, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { HERO_SLIDE_THEMES, HERO_TEMPLATE_CATEGORIES, buildHeroSlideTemplates } from '../../lib/heroSlideTemplates';
import type {
    HeroSlideTemplateContext,
    HeroSlideTemplateItem,
    HeroTemplateCategory,
} from '../../lib/heroSlideTemplates';
import { HeroSlideVisualBackground } from '../portal/HeroSlideVisualBackground';
import { AppModal } from '../ui/AppModal';

interface HeroSlideTemplateModalProps {
    open: boolean;
    onClose: () => void;
    context: HeroSlideTemplateContext;
    currentSlideCount: number;
    maxSlides?: number;
    insertingId?: string | null;
    mode?: 'gallery' | 'fill_form';
    onCustomize: (template: HeroSlideTemplateItem) => void;
    onQuickInsert?: (template: HeroSlideTemplateItem) => void;
}

export function HeroSlideTemplateModal({
    open,
    onClose,
    context,
    currentSlideCount,
    maxSlides = 12,
    insertingId = null,
    mode = 'gallery',
    onCustomize,
    onQuickInsert,
}: HeroSlideTemplateModalProps) {
    const [activeCategory, setActiveCategory] = useState<HeroTemplateCategory>('all');

    const templates = useMemo(() => buildHeroSlideTemplates(context), [context]);
    const filteredTemplates = useMemo(
        () => (activeCategory === 'all' ? templates : templates.filter((item) => item.category === activeCategory)),
        [templates, activeCategory],
    );

    const remainingSlots = Math.max(0, maxSlides - currentSlideCount);
    const limitReached = remainingSlots === 0 && mode === 'gallery';

    return (
        <AppModal
            open={open}
            onClose={onClose}
            title="Galeri Template Hero Slider Siap Pakai"
            subtitle={
                mode === 'fill_form'
                    ? 'Pilih salah satu template untuk mengisi teks & warna tema slide yang sedang Anda edit.'
                    : `Pilih template siap pakai untuk langsung dipasang atau disesuaikan teks, tombol, warna, dan fotonya (${remainingSlots} slot tersisa dari ${maxSlides}).`
            }
            size="xl"
            closeOnBackdrop
            headerIcon={
                <span className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-[#01a9ac]/15 text-[#01a9ac]">
                    <LayoutTemplate className="h-4 w-4" />
                </span>
            }
            footer={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <span className="text-[11.5px] text-[var(--text-muted)]">
                        Semua template dapat diubah teks, tombol aksi, warna tema, maupun ditambah foto latar sendiri.
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="min-h-[36px] cursor-pointer rounded-[2px] border border-[var(--border-default)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--text-primary)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                    >
                        Tutup
                    </button>
                </div>
            }
        >
            <div className="space-y-4">
                {/* Category Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                    {HERO_TEMPLATE_CATEGORIES.map((cat) => {
                        const active = activeCategory === cat.key;
                        return (
                            <button
                                key={cat.key}
                                type="button"
                                onClick={() => setActiveCategory(cat.key)}
                                className={`min-h-[32px] cursor-pointer rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                                    active
                                        ? 'bg-[#01a9ac] text-white'
                                        : 'border border-[var(--border-default)] bg-[var(--surface-canvas)] text-[var(--text-muted)] hover:border-[#01a9ac] hover:text-[#01a9ac]'
                                }`}
                            >
                                {cat.label}
                            </button>
                        );
                    })}
                </div>

                {limitReached && (
                    <div className="rounded-[4px] border border-[#fe9365]/40 bg-[#fe9365]/10 px-3.5 py-2.5 text-[12px] text-[var(--text-heading)]">
                        Batas maksimal <strong>{maxSlides} slide</strong> telah tercapai. Hapus salah satu slide lama
                        terlebih dahulu untuk menambah slide baru.
                    </div>
                )}

                {/* Visual Template Cards */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {filteredTemplates.map((tpl) => {
                        const themeSpec = HERO_SLIDE_THEMES[tpl.theme_preset];
                        const isBusy = insertingId === tpl.id;
                        return (
                            <div
                                key={tpl.id}
                                className="flex flex-col overflow-hidden rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-card)] transition-colors hover:border-[#01a9ac]/60"
                            >
                                {/* Live 16:9 Mini Hero Preview */}
                                <div className="relative aspect-[16/9] overflow-hidden bg-[#121c2d] p-4 text-white">
                                    <HeroSlideVisualBackground themePreset={tpl.theme_preset} compact />
                                    <div className="relative z-10 flex h-full flex-col justify-between">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="inline-flex max-w-[75%] items-center gap-1 truncate rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wide uppercase backdrop-blur-xs">
                                                <Sparkles className="h-2.5 w-2.5 shrink-0 text-[#0df3a3]" />
                                                <span className="truncate">{tpl.badge}</span>
                                            </span>
                                            <span className="shrink-0 rounded-[3px] bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white/90">
                                                {themeSpec.shortLabel}
                                            </span>
                                        </div>

                                        <div className="my-auto py-1">
                                            <h4 className="m-0 line-clamp-2 text-[14.5px] leading-snug font-extrabold text-white">
                                                {tpl.title}
                                            </h4>
                                            <p className="mt-1 mb-0 line-clamp-2 text-[11px] leading-relaxed text-white/85">
                                                {tpl.subtitle}
                                            </p>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="inline-flex items-center gap-1 rounded-[5px] bg-gradient-to-r from-[#0ac282] to-[#01a9ac] px-2.5 py-1 text-[10.5px] font-bold text-white shadow-xs">
                                                <span>{tpl.cta_primary_label}</span>
                                                <ArrowRight className="h-2.5 w-2.5" />
                                            </span>
                                            {tpl.cta_secondary_label && (
                                                <span className="inline-flex items-center rounded-[5px] border border-white/35 bg-white/12 px-2.5 py-1 text-[10.5px] font-semibold text-white">
                                                    {tpl.cta_secondary_label}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Card Meta & Actions */}
                                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <h5 className="m-0 text-[13.5px] font-bold text-[var(--text-heading)]">
                                                {tpl.name}
                                            </h5>
                                            <span className="shrink-0 rounded-[3px] bg-[var(--surface-canvas)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
                                                {tpl.categoryLabel}
                                            </span>
                                        </div>
                                        <p className="mt-1 mb-0 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                                            {tpl.summary}
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-default)] pt-2.5">
                                        {mode === 'fill_form' ? (
                                            <button
                                                type="button"
                                                onClick={() => onCustomize(tpl)}
                                                className="inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                                            >
                                                <Check className="h-3.5 w-3.5" />
                                                <span>Gunakan ke Form Slide</span>
                                            </button>
                                        ) : (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={limitReached || insertingId !== null}
                                                    onClick={() => onCustomize(tpl)}
                                                    className="inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                    <span>Sesuaikan & Simpan</span>
                                                </button>
                                                {onQuickInsert && (
                                                    <button
                                                        type="button"
                                                        disabled={limitReached || insertingId !== null}
                                                        onClick={() => onQuickInsert(tpl)}
                                                        className="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-[2px] border border-[#0ac282] px-3 py-1.5 text-[12px] font-semibold text-[#0ac282] transition-colors hover:bg-[#0ac282] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" />
                                                        <span>{isBusy ? 'Memasang...' : 'Pasang Langsung'}</span>
                                                    </button>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </AppModal>
    );
}
