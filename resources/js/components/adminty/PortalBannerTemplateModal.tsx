import { ArrowRight, Check, LayoutTemplate, Pencil, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
    BANNER_ACCENT_THEMES,
    BANNER_TEMPLATE_CATEGORIES,
    buildPortalBannerTemplates,
} from '../../lib/portalBannerTemplates';
import type {
    BannerTemplateCategory,
    PortalBannerTemplateContext,
    PortalBannerTemplateItem,
} from '../../lib/portalBannerTemplates';
import { BannerVisualHeader } from '../portal/BannerVisualHeader';
import { AppModal } from '../ui/AppModal';

interface PortalBannerTemplateModalProps {
    open: boolean;
    onClose: () => void;
    context: PortalBannerTemplateContext;
    currentBannerCount: number;
    maxBanners?: number;
    insertingId?: string | null;
    mode?: 'gallery' | 'fill_form';
    onCustomize: (template: PortalBannerTemplateItem) => void;
    onQuickInsert?: (template: PortalBannerTemplateItem) => void;
}

export function PortalBannerTemplateModal({
    open,
    onClose,
    context,
    currentBannerCount,
    maxBanners = 10,
    insertingId = null,
    mode = 'gallery',
    onCustomize,
    onQuickInsert,
}: PortalBannerTemplateModalProps) {
    const [activeCategory, setActiveCategory] = useState<BannerTemplateCategory>('all');

    const templates = useMemo(() => buildPortalBannerTemplates(context), [context]);
    const filteredTemplates = useMemo(
        () => (activeCategory === 'all' ? templates : templates.filter((item) => item.category === activeCategory)),
        [templates, activeCategory],
    );

    const remainingSlots = Math.max(0, maxBanners - currentBannerCount);
    const limitReached = remainingSlots === 0 && mode === 'gallery';

    return (
        <AppModal
            open={open}
            onClose={onClose}
            title="Galeri Template Banner Informasi Siap Pakai"
            subtitle={
                mode === 'fill_form'
                    ? 'Pilih salah satu template untuk mengisi isi informasi, warna aksen, dan tombol aksi pada form banner.'
                    : `Pilih template banner siap pakai untuk langsung dipasang atau disesuaikan isi, warna, tombol, dan fotonya (${remainingSlots} slot tersisa dari ${maxBanners}).`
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
                        Seluruh template banner bebas diubah judul, deskripsi, tautan, warna aksen, maupun ditambah
                        poster/foto sendiri.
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
                    {BANNER_TEMPLATE_CATEGORIES.map((cat) => {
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
                        Batas maksimal <strong>{maxBanners} banner</strong> telah tercapai. Hapus salah satu banner lama
                        terlebih dahulu untuk menambah banner baru.
                    </div>
                )}

                {/* Visual Banner Template Cards */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {filteredTemplates.map((tpl) => {
                        const accent = BANNER_ACCENT_THEMES[tpl.accent_theme];
                        const isBusy = insertingId === tpl.id;
                        return (
                            <div
                                key={tpl.id}
                                className="flex flex-col overflow-hidden rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-card)] transition-colors hover:border-[#01a9ac]/60"
                            >
                                {/* Live Banner Visual Header */}
                                <div className="relative aspect-[16/7] w-full overflow-hidden border-b border-[var(--border-default)]">
                                    <BannerVisualHeader accentTheme={tpl.accent_theme} badge={tpl.badge} />
                                    <span className="absolute top-3 right-3 z-10 rounded-[3px] bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white/95">
                                        {accent.shortLabel}
                                    </span>
                                </div>

                                {/* Preview Content & Actions */}
                                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[11px] font-bold text-[#01a9ac]">{tpl.name}</span>
                                            <span className="shrink-0 rounded-[3px] bg-[var(--surface-canvas)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
                                                {tpl.categoryLabel}
                                            </span>
                                        </div>
                                        <h4 className="mt-1 mb-1 line-clamp-2 text-[14px] leading-snug font-bold text-[var(--text-heading)]">
                                            {tpl.title}
                                        </h4>
                                        <p className="m-0 line-clamp-2 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                                            {tpl.description}
                                        </p>
                                        <div className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-bold text-[#01a9ac]">
                                            <span>{tpl.cta_label}</span>
                                            <ArrowRight className="h-3 w-3" />
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-default)] pt-2.5">
                                        {mode === 'fill_form' ? (
                                            <button
                                                type="button"
                                                onClick={() => onCustomize(tpl)}
                                                className="inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#018e91]"
                                            >
                                                <Check className="h-3.5 w-3.5" />
                                                <span>Gunakan ke Form Banner</span>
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
