import { router } from '@inertiajs/react';
import {
    ChevronDown,
    ChevronUp,
    ExternalLink,
    Globe,
    Image as ImageIcon,
    Search,
    Share2,
    ShieldCheck,
    Sparkles,
    Trash2,
    Upload,
} from 'lucide-react';
import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { useConfirm } from '../ui/ConfirmDialog';
import { CustomSelect } from '../ui/CustomSelect';
import { ToggleRow } from '../ui/ToggleSwitch';
import type { PortalSeoData } from '../../types/spmb';

export interface PortalSeoFormValues {
    seo_meta_title: string;
    seo_meta_description: string;
    seo_meta_keywords: string;
    seo_og_title: string;
    seo_og_description: string;
    seo_og_image_alt: string;
    seo_twitter_card: string;
    seo_twitter_site: string;
    seo_site_url_override: string;
    seo_allow_indexing: boolean;
    seo_enable_faq_schema: boolean;
    seo_google_site_verification: string;
    seo_bing_site_verification: string;
}

interface PortalSeoCmsTabProps {
    values: PortalSeoFormValues;
    errors: Partial<Record<keyof PortalSeoFormValues, string>>;
    seoMeta?: PortalSeoData;
    schoolName: string;
    appName: string;
    schoolLogoUrl: string | null;
    fallbackHeroSubtitle: string;
    fallbackBannerUrl: string | null;
    onChange: <K extends keyof PortalSeoFormValues>(key: K, value: PortalSeoFormValues[K]) => void;
}

type PreviewChannel = 'whatsapp' | 'facebook' | 'twitter' | 'google';

function drawWrappedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
    maxLines: number,
): number {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width > maxWidth && current) {
            lines.push(current);
            current = word;
            if (lines.length === maxLines - 1) break;
        } else {
            current = candidate;
        }
    }
    if (current) lines.push(current);

    let consumed = lines.length;
    if (consumed > maxLines) consumed = maxLines;
    const totalWordsDrawn = lines.join(' ').split(/\s+/).filter(Boolean).length;
    if (totalWordsDrawn < words.length && lines.length > 0) {
        let last = lines[lines.length - 1];
        while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
            last = last.slice(0, -1).trimEnd();
        }
        lines[lines.length - 1] = `${last}…`;
    }

    let cursorY = y;
    for (const line of lines.slice(0, maxLines)) {
        ctx.fillText(line, x, cursorY);
        cursorY += lineHeight;
    }
    return cursorY;
}

async function resizeCoverToOgJpeg(file: File): Promise<File> {
    const bitmap = await createImageBitmap(file);
    const targetW = 1200;
    const targetH = 630;
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia');

    const srcRatio = bitmap.width / bitmap.height;
    const dstRatio = targetW / targetH;
    let sx = 0;
    let sy = 0;
    let sw = bitmap.width;
    let sh = bitmap.height;
    if (srcRatio > dstRatio) {
        sw = bitmap.height * dstRatio;
        sx = (bitmap.width - sw) / 2;
    } else {
        sh = bitmap.width / dstRatio;
        sy = (bitmap.height - sh) / 2;
    }

    ctx.fillStyle = '#0f2d38';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, targetW, targetH);
    bitmap.close?.();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('Gagal memproses gambar');
    return new File([blob], 'og-image-1200x630.jpg', { type: 'image/jpeg' });
}

async function generateOfflineOgCardFile(opts: {
    appName: string;
    schoolName: string;
    title: string;
    subtitle: string;
    schoolLogoUrl: string | null;
}): Promise<File> {
    const w = 1200;
    const h = 630;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia');

    // Deep Adminty Teal-to-Navy Gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f2d38');
    grad.addColorStop(0.58, '#0b5d69');
    grad.addColorStop(1, '#01a9ac');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric grid & rings (100% vector, zero external images)
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }
    for (let y = 0; y <= h; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(1050, 140, 210, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(1050, 140, 140, 0, Math.PI * 2);
    ctx.stroke();

    // Accent bar bottom
    ctx.fillStyle = '#0ac282';
    ctx.fillRect(0, h - 10, w, 10);

    // Badge
    ctx.fillStyle = 'rgba(10,194,130,0.22)';
    ctx.beginPath();
    ctx.roundRect(72, 72, 260, 42, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,194,130,0.75)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#ecfdf5';
    ctx.font = 'bold 18px "Open Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText('PORTAL RESMI SPMB', 96, 99);

    // Optional School Logo in crisp white rounded frame
    let textStartX = 72;
    if (opts.schoolLogoUrl) {
        try {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            await new Promise<void>((resolve, reject) => {
                img.onload = () => resolve();
                img.onerror = () => reject(new Error('Logo gagal dimuat'));
                img.src = opts.schoolLogoUrl!;
            });
            ctx.fillStyle = 'rgba(255,255,255,0.96)';
            ctx.beginPath();
            ctx.roundRect(968, 224, 164, 164, 14);
            ctx.fill();
            const pad = 16;
            const scale = Math.min((164 - pad * 2) / img.width, (164 - pad * 2) / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, 968 + (164 - dw) / 2, 224 + (164 - dh) / 2, dw, dh);
        } catch {
            // Skip logo cleanly if unavailable
        }
    }

    // Main title
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px "Open Sans", "Segoe UI", Arial, sans-serif';
    const maxTextW = opts.schoolLogoUrl ? 840 : 1040;
    const afterTitleY = drawWrappedText(ctx, opts.title, textStartX, 200, maxTextW, 66, 2);

    // Subtitle / description
    ctx.fillStyle = 'rgba(241,245,249,0.9)';
    ctx.font = '500 25px "Open Sans", "Segoe UI", Arial, sans-serif';
    drawWrappedText(ctx, opts.subtitle, textStartX, afterTitleY + 26, maxTextW, 38, 3);

    // Footer bar inside card
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(72, 520, 1056, 1.5);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px "Open Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(opts.schoolName, 72, 566);

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 18px "Open Sans", "Segoe UI", Arial, sans-serif';
    const tag = `${opts.appName || 'Portal SPMB'} · Daftar Online`;
    const tagW = ctx.measureText(tag).width;
    ctx.fillText(tag, 1128 - tagW, 565);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) throw new Error('Gagal membuat kartu OG');
    return new File([blob], 'og-card-auto-1200x630.jpg', { type: 'image/jpeg' });
}

export function PortalSeoCmsTab({
    values,
    errors,
    seoMeta,
    schoolName,
    appName,
    schoolLogoUrl,
    fallbackHeroSubtitle,
    fallbackBannerUrl,
    onChange,
}: PortalSeoCmsTabProps) {
    const confirm = useConfirm();
    const [previewChannel, setPreviewChannel] = useState<PreviewChannel>('whatsapp');
    const [showVerification, setShowVerification] = useState(
        Boolean(values.seo_google_site_verification || values.seo_bing_site_verification),
    );
    const [uploadingOg, setUploadingOg] = useState(false);

    const effectiveTitle = (values.seo_meta_title || `${appName || 'Portal SPMB'} — ${schoolName}`).trim();
    const effectiveOgTitle = (values.seo_og_title || effectiveTitle).trim();
    const effectiveDesc = (
        values.seo_meta_description ||
        fallbackHeroSubtitle ||
        `Portal resmi Sistem Penerimaan Murid Baru (SPMB) ${schoolName}. Lihat jadwal gelombang, jurusan, syarat berkas, dan daftar online.`
    ).trim();
    const effectiveOgDesc = (values.seo_og_description || effectiveDesc).trim();
    const previewUrl = (
        values.seo_site_url_override ||
        (typeof window !== 'undefined' ? window.location.origin : 'https://spmb.sekolah.sch.id')
    ).replace(/\/$/, '');
    const previewHost = previewUrl.replace(/^https?:\/\//, '');
    const previewImgUrl = seoMeta?.og_image_url || fallbackBannerUrl || schoolLogoUrl;

    const titleLen = effectiveTitle.length;
    const descLen = effectiveDesc.length;

    const uploadProcessedFile = (file: File) => {
        setUploadingOg(true);
        router.post(
            '/admin/portal-manager/og-image',
            { image: file },
            {
                forceFormData: true,
                preserveScroll: true,
                onFinish: () => setUploadingOg(false),
            },
        );
    };

    const handleUploadOgImage = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
            const processed = await resizeCoverToOgJpeg(file);
            uploadProcessedFile(processed);
        } catch {
            uploadProcessedFile(file);
        } finally {
            event.target.value = '';
        }
    };

    const handleGenerateAutoCard = async () => {
        setUploadingOg(true);
        try {
            const file = await generateOfflineOgCardFile({
                appName,
                schoolName,
                title: effectiveOgTitle,
                subtitle: effectiveOgDesc,
                schoolLogoUrl,
            });
            uploadProcessedFile(file);
        } catch {
            setUploadingOg(false);
        }
    };

    const handleDeleteOgImage = async () => {
        const ok = await confirm({
            title: 'Hapus Gambar Pratinjau OG?',
            message: 'Gambar Open Graph kustom akan dihapus dan otomatis kembali memakai banner/logo sekolah.',
            confirmLabel: 'Hapus Gambar',
            variant: 'danger',
        });
        if (!ok) return;
        router.delete('/admin/portal-manager/og-image', { preserveScroll: true });
    };

    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Column: SEO & Open Graph Controls */}
            <div className="space-y-4 lg:col-span-7">
                {/* Indexing & Schema Toggles */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <ToggleRow
                        size="sm"
                        variant="success"
                        checked={values.seo_allow_indexing}
                        onChange={(val) => onChange('seo_allow_indexing', val)}
                        label="Izinkan Pengindeksan Mesin Pencari"
                        description="Tampilkan portal publik di Google & sitemap.xml."
                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3"
                    />
                    <ToggleRow
                        size="sm"
                        variant="primary"
                        checked={values.seo_enable_faq_schema}
                        onChange={(val) => onChange('seo_enable_faq_schema', val)}
                        label="Skema FAQ Otomatis (Rich Result)"
                        description="Kirim daftar FAQ ke hasil pencarian Google."
                        className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3"
                    />
                </div>

                {/* Core Search Meta */}
                <div className="space-y-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                    <div className="flex items-center gap-2 border-b border-[var(--border-default)] pb-2 text-[13px] font-bold text-[var(--text-heading)]">
                        <Search className="h-4 w-4 text-[#01a9ac]" />
                        <span>Metadata Mesin Pencari (Google / Bing)</span>
                    </div>

                    <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                            <label className="text-[12px] font-semibold">Judul SEO (Meta Title)</label>
                            <span
                                className={`text-[10.5px] font-semibold ${
                                    titleLen > 65 ? 'text-[#fe9365]' : 'text-[#0ac282]'
                                }`}
                            >
                                {titleLen}/60 ideal
                            </span>
                        </div>
                        <input
                            type="text"
                            maxLength={120}
                            value={values.seo_meta_title}
                            onChange={(e) => onChange('seo_meta_title', e.target.value)}
                            placeholder={`${appName || 'Portal SPMB'} — ${schoolName}`}
                            className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[12.5px] outline-none focus:border-[#01a9ac]"
                        />
                    </div>

                    <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                            <label className="text-[12px] font-semibold">Deskripsi Meta</label>
                            <span
                                className={`text-[10.5px] font-semibold ${
                                    descLen > 165 ? 'text-[#fe9365]' : 'text-[#0ac282]'
                                }`}
                            >
                                {descLen}/160 ideal
                            </span>
                        </div>
                        <textarea
                            rows={2}
                            maxLength={220}
                            value={values.seo_meta_description}
                            onChange={(e) => onChange('seo_meta_description', e.target.value)}
                            placeholder={fallbackHeroSubtitle || 'Ringkasan singkat SPMB sekolah Anda untuk Google...'}
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[12.5px] outline-none focus:border-[#01a9ac]"
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[12px] font-semibold">Kata Kunci (Opsional)</label>
                            <input
                                type="text"
                                maxLength={255}
                                value={values.seo_meta_keywords}
                                onChange={(e) => onChange('seo_meta_keywords', e.target.value)}
                                placeholder="spmb, ppdb, daftar sekolah"
                                className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[12.5px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12px] font-semibold">
                                Domain Kanonis Kustom (Opsional)
                            </label>
                            <input
                                type="text"
                                maxLength={200}
                                value={values.seo_site_url_override}
                                onChange={(e) => onChange('seo_site_url_override', e.target.value)}
                                placeholder="https://spmb.sekolah.sch.id"
                                className={`h-[36px] w-full rounded-[2px] border bg-[var(--surface-input)] px-3 text-[12.5px] outline-none focus:border-[#01a9ac] ${
                                    errors.seo_site_url_override ? 'border-[#fe5d70]' : 'border-[var(--border-input)]'
                                }`}
                            />
                            {errors.seo_site_url_override && (
                                <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">{errors.seo_site_url_override}</p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Open Graph & Social Card */}
                <div className="space-y-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                    <div className="flex items-center gap-2 border-b border-[var(--border-default)] pb-2 text-[13px] font-bold text-[var(--text-heading)]">
                        <Share2 className="h-4 w-4 text-[#01a9ac]" />
                        <span>Open Graph & Kartu Media Sosial (WhatsApp, Facebook, X)</span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[12px] font-semibold">Judul Berbagi (Opsional)</label>
                            <input
                                type="text"
                                maxLength={120}
                                value={values.seo_og_title}
                                onChange={(e) => onChange('seo_og_title', e.target.value)}
                                placeholder="Kosongkan untuk ikut Judul SEO"
                                className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[12.5px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12px] font-semibold">Teks Alt Gambar OG</label>
                            <input
                                type="text"
                                maxLength={140}
                                value={values.seo_og_image_alt}
                                onChange={(e) => onChange('seo_og_image_alt', e.target.value)}
                                placeholder={`SPMB ${schoolName}`}
                                className="h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 text-[12.5px] outline-none focus:border-[#01a9ac]"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-[12px] font-semibold">Deskripsi Berbagi (Opsional)</label>
                        <textarea
                            rows={2}
                            maxLength={220}
                            value={values.seo_og_description}
                            onChange={(e) => onChange('seo_og_description', e.target.value)}
                            placeholder="Kosongkan untuk otomatis mengikuti Deskripsi Meta"
                            className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[12.5px] outline-none focus:border-[#01a9ac]"
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[12px] font-semibold">Format Kartu X / Twitter</label>
                            <CustomSelect
                                size="sm"
                                value={values.seo_twitter_card || 'summary_large_image'}
                                onChange={(val) => onChange('seo_twitter_card', val)}
                                options={[
                                    { value: 'summary_large_image', label: 'Gambar Lebar (1200×630)' },
                                    { value: 'summary', label: 'Ringkas Persegi' },
                                ]}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12px] font-semibold">
                                Username X / Twitter (Opsional)
                            </label>
                            <input
                                type="text"
                                maxLength={32}
                                value={values.seo_twitter_site}
                                onChange={(e) => onChange('seo_twitter_site', e.target.value)}
                                placeholder="@namasekolah"
                                className={`h-[34px] w-full rounded-[2px] border bg-[var(--surface-input)] px-3 text-[12px] outline-none focus:border-[#01a9ac] ${
                                    errors.seo_twitter_site ? 'border-[#fe5d70]' : 'border-[var(--border-input)]'
                                }`}
                            />
                            {errors.seo_twitter_site && (
                                <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">{errors.seo_twitter_site}</p>
                            )}
                        </div>
                    </div>

                    {/* OG Image Upload + 1-Click Auto Generator */}
                    <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-3">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[12px] font-bold text-[var(--text-heading)]">
                                Gambar Pratinjau Open Graph (1200×630 px)
                            </span>
                            <span
                                className={`rounded-[2px] px-2 py-0.5 text-[10.5px] font-semibold text-white ${
                                    seoMeta?.has_custom_og_image ? 'bg-[#0ac282]' : 'bg-[#01a9ac]'
                                }`}
                            >
                                {seoMeta?.has_custom_og_image ? 'Gambar Kustom' : 'Fallback Otomatis'}
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex h-[32px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3 text-[11.5px] font-semibold text-white hover:bg-[#018e91]">
                                <Upload className="h-3.5 w-3.5" />
                                <span>{uploadingOg ? 'Memproses...' : 'Unggah Gambar'}</span>
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    disabled={uploadingOg}
                                    onChange={(e) => void handleUploadOgImage(e)}
                                />
                            </label>
                            <button
                                type="button"
                                disabled={uploadingOg}
                                onClick={() => void handleGenerateAutoCard()}
                                className="inline-flex h-[32px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 text-[11.5px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Buat Kartu OG Otomatis</span>
                            </button>
                            {seoMeta?.has_custom_og_image && (
                                <button
                                    type="button"
                                    onClick={() => void handleDeleteOgImage()}
                                    className="inline-flex h-[32px] cursor-pointer items-center gap-1 rounded-[2px] border border-[#fe5d70] px-2.5 text-[11.5px] font-semibold text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Hapus</span>
                                </button>
                            )}
                        </div>
                        <p className="mt-1.5 mb-0 text-[11px] text-[var(--text-muted)]">
                            Format PNG/JPG/WEBP (otomatis dipotong tepat 1200×630 JPEG agar tampil tajam di WhatsApp,
                            Facebook & X). Bila kosong, otomatis memakai Banner / Slide pertama / Logo Sekolah.
                        </p>
                    </div>
                </div>

                {/* Collapsible Verification Tokens */}
                <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)]">
                    <button
                        type="button"
                        onClick={() => setShowVerification((v) => !v)}
                        className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--text-heading)]"
                    >
                        <span className="inline-flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4 text-[#01a9ac]" />
                            Verifikasi Pemilik Google Search Console / Bing (Opsional)
                        </span>
                        {showVerification ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    {showVerification && (
                        <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-default)] p-3.5 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-[11.5px] font-semibold">
                                    Token Google Site Verification
                                </label>
                                <input
                                    type="text"
                                    maxLength={128}
                                    value={values.seo_google_site_verification}
                                    onChange={(e) => onChange('seo_google_site_verification', e.target.value)}
                                    placeholder="Kode content= dari Google"
                                    className={`h-[34px] w-full rounded-[2px] border bg-[var(--surface-input)] px-3 font-mono text-[11.5px] outline-none focus:border-[#01a9ac] ${
                                        errors.seo_google_site_verification
                                            ? 'border-[#fe5d70]'
                                            : 'border-[var(--border-input)]'
                                    }`}
                                />
                                {errors.seo_google_site_verification && (
                                    <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                        {errors.seo_google_site_verification}
                                    </p>
                                )}
                            </div>
                            <div>
                                <label className="mb-1 block text-[11.5px] font-semibold">
                                    Token Bing Webmaster (msvalidate.01)
                                </label>
                                <input
                                    type="text"
                                    maxLength={128}
                                    value={values.seo_bing_site_verification}
                                    onChange={(e) => onChange('seo_bing_site_verification', e.target.value)}
                                    placeholder="Kode content= dari Bing"
                                    className={`h-[34px] w-full rounded-[2px] border bg-[var(--surface-input)] px-3 font-mono text-[11.5px] outline-none focus:border-[#01a9ac] ${
                                        errors.seo_bing_site_verification
                                            ? 'border-[#fe5d70]'
                                            : 'border-[var(--border-input)]'
                                    }`}
                                />
                                {errors.seo_bing_site_verification && (
                                    <p className="mt-1 mb-0 text-[11px] text-[#fe5d70]">
                                        {errors.seo_bing_site_verification}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Right Column: Live Offline Share Previews */}
            <div className="space-y-4 lg:col-span-5">
                <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--text-heading)]">
                            <Globe className="h-4 w-4 text-[#01a9ac]" />
                            Pratinjau Tautan Langsung
                        </span>
                        <div className="flex flex-wrap gap-1">
                            {(['whatsapp', 'facebook', 'twitter', 'google'] as const).map((ch) => (
                                <button
                                    key={ch}
                                    type="button"
                                    onClick={() => setPreviewChannel(ch)}
                                    className={`cursor-pointer rounded-[2px] px-2 py-1 text-[10.5px] font-semibold capitalize transition-colors ${
                                        previewChannel === ch
                                            ? 'bg-[#01a9ac] text-white'
                                            : 'bg-[var(--surface-card)] text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                                    }`}
                                >
                                    {ch === 'twitter' ? 'X' : ch}
                                </button>
                            ))}
                        </div>
                    </div>

                    {previewChannel === 'google' ? (
                        <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] p-4">
                            <div className="mb-1 flex items-center gap-2">
                                <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-[var(--border-default)] bg-white">
                                    {schoolLogoUrl ? (
                                        <img src={schoolLogoUrl} alt="" className="h-full w-full object-contain" />
                                    ) : (
                                        <Globe className="h-3.5 w-3.5 text-[#01a9ac]" />
                                    )}
                                </span>
                                <div className="min-w-0 leading-tight">
                                    <div className="truncate text-[12px] font-semibold text-[var(--text-heading)]">
                                        {schoolName}
                                    </div>
                                    <div className="truncate text-[11px] text-[var(--text-muted)]">{previewUrl}</div>
                                </div>
                            </div>
                            <div className="mt-1.5 text-[16px] leading-snug font-semibold text-[#1a0dab] dark:text-[#8ab4f8]">
                                {effectiveTitle}
                            </div>
                            <p className="mt-1 mb-0 line-clamp-2 text-[12.5px] leading-relaxed text-[var(--text-muted)]">
                                {effectiveDesc}
                            </p>
                        </div>
                    ) : previewChannel === 'whatsapp' ? (
                        <div className="rounded-[6px] bg-[#e5ddd5] p-3 dark:bg-[#0b141a]">
                            <div className="ml-auto max-w-[320px] overflow-hidden rounded-[6px] bg-[#dcf8c6] shadow-xs dark:bg-[#005c4b]">
                                {previewImgUrl ? (
                                    <div className="aspect-[1200/630] w-full overflow-hidden bg-[#0f2d38]">
                                        <img src={previewImgUrl} alt="" className="h-full w-full object-cover" />
                                    </div>
                                ) : (
                                    <div className="flex aspect-[1200/630] items-center justify-center bg-[#0f2d38] text-white/60">
                                        <ImageIcon className="h-8 w-8" />
                                    </div>
                                )}
                                <div className="space-y-0.5 bg-black/[0.04] px-3 py-2 dark:bg-black/20">
                                    <div className="truncate text-[10.5px] uppercase text-[#54656f] dark:text-[#a6c1ba]">
                                        {previewHost}
                                    </div>
                                    <div className="line-clamp-2 text-[12.5px] leading-snug font-bold text-[#111b21] dark:text-[#e9edef]">
                                        {effectiveOgTitle}
                                    </div>
                                    <div className="line-clamp-2 text-[11px] leading-snug text-[#54656f] dark:text-[#c1d4cf]">
                                        {effectiveOgDesc}
                                    </div>
                                </div>
                                <div className="px-3 py-1.5 text-[11.5px] text-[#027eb5] underline dark:text-[#53bdeb]">
                                    {previewUrl}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div
                            className={`overflow-hidden rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-card)] ${
                                previewChannel === 'twitter' && values.seo_twitter_card === 'summary'
                                    ? 'flex items-stretch'
                                    : ''
                            }`}
                        >
                            {previewImgUrl ? (
                                <div
                                    className={`overflow-hidden bg-[#0f2d38] ${
                                        previewChannel === 'twitter' && values.seo_twitter_card === 'summary'
                                            ? 'w-28 shrink-0'
                                            : 'aspect-[1200/630] w-full'
                                    }`}
                                >
                                    <img src={previewImgUrl} alt="" className="h-full w-full object-cover" />
                                </div>
                            ) : (
                                <div className="flex aspect-[1200/630] items-center justify-center bg-[#0f2d38] text-white/60">
                                    <ImageIcon className="h-8 w-8" />
                                </div>
                            )}
                            <div className="min-w-0 space-y-1 p-3">
                                <div className="truncate text-[10.5px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
                                    {previewHost}
                                </div>
                                <div className="line-clamp-2 text-[13px] leading-snug font-bold text-[var(--text-heading)]">
                                    {effectiveOgTitle}
                                </div>
                                <div className="line-clamp-2 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                                    {effectiveOgDesc}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Quick Inspector Links */}
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border-default)] pt-3 text-[11.5px]">
                        <a
                            href="/robots.txt"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1 font-semibold text-[var(--text-primary)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                        >
                            <span>robots.txt</span>
                            <ExternalLink className="h-3 w-3" />
                        </a>
                        <a
                            href="/sitemap.xml"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1 font-semibold text-[var(--text-primary)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                        >
                            <span>sitemap.xml</span>
                            <ExternalLink className="h-3 w-3" />
                        </a>
                        {seoMeta?.has_custom_og_image && (
                            <a
                                href={seoMeta.og_image_url ?? '/branding/og-image'}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1 font-semibold text-[#0ac282] hover:border-[#0ac282]"
                            >
                                <span>Gambar OG</span>
                                <ExternalLink className="h-3 w-3" />
                            </a>
                        )}
                    </div>
                </div>

                {/* Privacy Protection Summary */}
                <div className="rounded-[4px] border-l-4 border-[#0ac282] bg-[#0ac282]/10 p-3 text-[12px] leading-relaxed">
                    <strong className="text-[#0ac282]">Perlindungan Privasi Otomatis</strong>
                    <p className="mt-1 mb-0 text-[var(--text-primary)]">
                        Halaman panel panitia (<code>/panitia</code>, <code>/admin</code>), portal peserta (
                        <code>/portal</code>), verifikasi QR siswa, lupa sandi, serta hasil pencarian{' '}
                        <code>/cek-status?q=...</code> otomatis disembunyikan dari mesin pencari.
                    </p>
                </div>
            </div>
        </div>
    );
}
