import { Crop, Minus, Plus, RotateCw, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import { AppModal } from './AppModal';

interface AvatarCropperModalProps {
    open: boolean;
    imageSrc: string | null;
    fileName?: string;
    saving?: boolean;
    onClose: () => void;
    onConfirm: (croppedFile: File) => void;
}

const VIEWPORT_SIZE = 260;
const OUTPUT_SIZE = 400;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

function clampOffset(
    offsetX: number,
    offsetY: number,
    effW: number,
    effH: number,
    zoom: number,
): { x: number; y: number } {
    if (effW <= 0 || effH <= 0) return { x: 0, y: 0 };
    const baseScale = Math.max(VIEWPORT_SIZE / effW, VIEWPORT_SIZE / effH);
    const scale = baseScale * zoom;
    const maxX = Math.max(0, (effW * scale - VIEWPORT_SIZE) / 2);
    const maxY = Math.max(0, (effH * scale - VIEWPORT_SIZE) / 2);
    return {
        x: Math.min(maxX, Math.max(-maxX, offsetX)),
        y: Math.min(maxY, Math.max(-maxY, offsetY)),
    };
}

/**
 * 100% offline interactive image cropper supporting mouse/touch pan, zoom in/out,
 * wheel zoom, 90° rotation, reset, and circle/square preview guide.
 * Exports a crisp 400x400 JPEG matching the preview 1:1.
 */
export function AvatarCropperModal({
    open,
    imageSrc,
    fileName = 'avatar.jpg',
    saving = false,
    onClose,
    onConfirm,
}: AvatarCropperModalProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const imageRef = useRef<HTMLImageElement | null>(null);
    const dragRef = useRef<{
        active: boolean;
        startX: number;
        startY: number;
        originX: number;
        originY: number;
    }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

    const [ready, setReady] = useState(false);
    const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [shapeGuide, setShapeGuide] = useState<'circle' | 'square'>('circle');

    const getEffectiveSize = useCallback((rot: number, size: { w: number; h: number }) => {
        const swapped = rot % 180 !== 0;
        return swapped ? { w: size.h, h: size.w } : size;
    }, []);

    useEffect(() => {
        if (!open || !imageSrc) {
            setReady(false);
            imageRef.current = null;
            return;
        }

        const img = new Image();
        img.onload = () => {
            imageRef.current = img;
            setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
            setZoom(1);
            setRotation(0);
            setOffset({ x: 0, y: 0 });
            setReady(true);
        };
        img.onerror = () => {
            setReady(false);
            imageRef.current = null;
        };
        img.src = imageSrc;
    }, [open, imageSrc]);

    const drawToCanvas = useCallback(
        (canvas: HTMLCanvasElement, size: number, ratio: number) => {
            const img = imageRef.current;
            if (!img || naturalSize.w <= 0 || naturalSize.h <= 0) return;

            const dpr = size === VIEWPORT_SIZE ? Math.min(2, window.devicePixelRatio || 1) : 1;
            const pixelSize = Math.round(size * dpr);
            if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
                canvas.width = pixelSize;
                canvas.height = pixelSize;
            }

            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            ctx.save();
            ctx.scale(dpr, dpr);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, size, size);

            const eff = getEffectiveSize(rotation, naturalSize);
            const baseScale = Math.max(VIEWPORT_SIZE / eff.w, VIEWPORT_SIZE / eff.h);
            const scale = baseScale * zoom * ratio;

            ctx.translate(size / 2 + offset.x * ratio, size / 2 + offset.y * ratio);
            ctx.rotate((rotation * Math.PI) / 180);
            ctx.scale(scale, scale);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, -naturalSize.w / 2, -naturalSize.h / 2, naturalSize.w, naturalSize.h);
            ctx.restore();
        },
        [naturalSize, rotation, zoom, offset, getEffectiveSize],
    );

    useEffect(() => {
        if (!ready || !canvasRef.current) return;
        drawToCanvas(canvasRef.current, VIEWPORT_SIZE, 1);
    }, [ready, drawToCanvas]);

    function updateZoom(nextZoom: number) {
        const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(nextZoom.toFixed(2))));
        const eff = getEffectiveSize(rotation, naturalSize);
        setZoom(clamped);
        setOffset((prev) => clampOffset(prev.x, prev.y, eff.w, eff.h, clamped));
    }

    function handleRotate() {
        const nextRot = (rotation + 90) % 360;
        const eff = getEffectiveSize(nextRot, naturalSize);
        setRotation(nextRot);
        setOffset((prev) => clampOffset(prev.x, prev.y, eff.w, eff.h, zoom));
    }

    function handleReset() {
        setZoom(1);
        setRotation(0);
        setOffset({ x: 0, y: 0 });
    }

    function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
        if (!ready) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = {
            active: true,
            startX: event.clientX,
            startY: event.clientY,
            originX: offset.x,
            originY: offset.y,
        };
    }

    function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
        if (!dragRef.current.active) return;
        const dx = event.clientX - dragRef.current.startX;
        const dy = event.clientY - dragRef.current.startY;
        const eff = getEffectiveSize(rotation, naturalSize);
        setOffset(clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy, eff.w, eff.h, zoom));
    }

    function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
        if (dragRef.current.active) {
            dragRef.current.active = false;
            try {
                event.currentTarget.releasePointerCapture(event.pointerId);
            } catch {
                // pointer already released
            }
        }
    }

    function handleWheel(event: ReactWheelEvent<HTMLDivElement>) {
        if (!ready) return;
        event.preventDefault();
        const delta = event.deltaY < 0 ? 0.1 : -0.1;
        updateZoom(zoom + delta);
    }

    function handleConfirmCrop() {
        if (!ready || !imageRef.current) return;
        const outCanvas = document.createElement('canvas');
        drawToCanvas(outCanvas, OUTPUT_SIZE, OUTPUT_SIZE / VIEWPORT_SIZE);
        outCanvas.toBlob(
            (blob) => {
                if (!blob) return;
                const safeBase = fileName.replace(/\.[^.]+$/, '') || 'avatar';
                const file = new File([blob], `${safeBase}.jpg`, { type: 'image/jpeg' });
                onConfirm(file);
            },
            'image/jpeg',
            0.9,
        );
    }

    return (
        <AppModal
            open={open}
            onClose={onClose}
            title="Sesuaikan Foto Profil"
            subtitle="Geser foto untuk mengatur posisi, atur zoom, atau putar sebelum menyimpan."
            size="sm"
            headerIcon={<Crop className="h-5 w-5 text-[#01a9ac]" />}
            footer={
                <>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="inline-flex min-h-[34px] cursor-pointer items-center rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--text-heading)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:opacity-50"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        disabled={!ready || saving}
                        onClick={handleConfirmCrop}
                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-4 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <Crop className="h-3.5 w-3.5" />
                        <span>{saving ? 'Menyimpan...' : 'Simpan Foto'}</span>
                    </button>
                </>
            }
        >
            <div className="space-y-4">
                {/* Interactive Crop Viewport */}
                <div className="flex flex-col items-center gap-2.5">
                    <div
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        onWheel={handleWheel}
                        style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
                        className="relative cursor-grab touch-none overflow-hidden rounded-[4px] border border-[var(--border-default)] bg-[#1f2937] select-none active:cursor-grabbing"
                    >
                        <canvas
                            ref={canvasRef}
                            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
                            className="block h-full w-full"
                        />

                        {/* Subtle Crop Mask Guide */}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <div
                                className={`h-[240px] w-[240px] border-2 border-white/90 transition-all ${
                                    shapeGuide === 'circle' ? 'rounded-full' : 'rounded-[6px]'
                                }`}
                                style={{ boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.45)' }}
                            />
                        </div>

                        {/* Rule-of-thirds subtle lines */}
                        <div className="pointer-events-none absolute inset-0 opacity-25">
                            <div className="absolute inset-y-0 left-1/3 w-px bg-white" />
                            <div className="absolute inset-y-0 left-2/3 w-px bg-white" />
                            <div className="absolute inset-x-0 top-1/3 h-px bg-white" />
                            <div className="absolute inset-x-0 top-2/3 h-px bg-white" />
                        </div>

                        {!ready && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-[12px] text-white">
                                Memuat foto...
                            </div>
                        )}
                    </div>

                    {/* Guide toggle */}
                    <div className="flex items-center gap-1 rounded-[3px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-0.5 text-[11px] font-semibold">
                        <button
                            type="button"
                            onClick={() => setShapeGuide('circle')}
                            className={`cursor-pointer rounded-[2px] px-2.5 py-1 transition-colors ${
                                shapeGuide === 'circle'
                                    ? 'bg-[#01a9ac] text-white'
                                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                            }`}
                        >
                            Bingkai Bulat
                        </button>
                        <button
                            type="button"
                            onClick={() => setShapeGuide('square')}
                            className={`cursor-pointer rounded-[2px] px-2.5 py-1 transition-colors ${
                                shapeGuide === 'square'
                                    ? 'bg-[#01a9ac] text-white'
                                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                            }`}
                        >
                            Bingkai Kotak
                        </button>
                    </div>
                </div>

                {/* Zoom Controls */}
                <div className="space-y-1.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3.5 py-3">
                    <div className="flex items-center justify-between text-[12px] font-semibold text-[var(--text-heading)]">
                        <span>Perbesar / Perkecil (Zoom)</span>
                        <span className="font-mono text-[#01a9ac]">{Math.round(zoom * 100)}%</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={() => updateZoom(zoom - 0.15)}
                            disabled={zoom <= MIN_ZOOM || !ready}
                            aria-label="Perkecil foto"
                            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:opacity-45"
                        >
                            <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                            type="range"
                            min={MIN_ZOOM}
                            max={MAX_ZOOM}
                            step={0.01}
                            value={zoom}
                            onChange={(e) => updateZoom(Number(e.target.value))}
                            aria-label="Tingkat zoom foto"
                            className="h-1.5 flex-1 cursor-pointer accent-[#01a9ac]"
                        />
                        <button
                            type="button"
                            onClick={() => updateZoom(zoom + 0.15)}
                            disabled={zoom >= MAX_ZOOM || !ready}
                            aria-label="Perbesar foto"
                            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:opacity-45"
                        >
                            <Plus className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>

                {/* Utility Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11.5px] text-[var(--text-muted)]">
                        Hasil akhir otomatis tersimpan berukuran 400×400 px.
                    </span>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={!ready}
                            onClick={handleRotate}
                            className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:opacity-50"
                        >
                            <RotateCw className="h-3.5 w-3.5" />
                            <span>Putar 90°</span>
                        </button>
                        <button
                            type="button"
                            disabled={!ready}
                            onClick={handleReset}
                            className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-muted)] hover:border-[#fe9365] hover:text-[#e66f3d] disabled:opacity-50"
                        >
                            <Undo2 className="h-3.5 w-3.5" />
                            <span>Reset</span>
                        </button>
                    </div>
                </div>
            </div>
        </AppModal>
    );
}
