import { Lock, Monitor, Moon, RotateCcw, Settings, Sun, Unlock, X } from 'lucide-react';
import { useState } from 'react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import type { LocalThemeConfig } from '../../hooks/useTheme';
import type { ThemeMode } from '../../types/spmb';
import { OverlayScrollArea } from '../ui/OverlayScrollArea';

interface CustomizerDrawerProps {
    config: LocalThemeConfig;
    resolvedTheme: 'light' | 'dark';
    globalEnforced: boolean;
    globalMode: ThemeMode;
    onSetMode: (mode: ThemeMode) => void;
    onSetForceMode: (force: boolean) => void;
    onSetSidebarTheme: (theme: 'dark' | 'light') => void;
    onSetHeaderTheme: (theme: 'light' | 'dark') => void;
    onSetActiveAccent: (accent: string) => void;
    onToggleSidebarCollapsed: () => void;
    onReset: () => void;
}

const ACCENT_SWATCHES = [
    { label: 'Coral', value: '#FE8A7D' },
    { label: 'Teal', value: '#01a9ac' },
    { label: 'Hijau', value: '#0ac282' },
    { label: 'Oranye', value: '#fe9365' },
    { label: 'Merah Muda', value: '#fe5d70' },
    { label: 'Biru Muda', value: '#2dcee3' },
];

export function CustomizerDrawer({
    config,
    resolvedTheme,
    globalEnforced,
    globalMode,
    onSetMode,
    onSetForceMode,
    onSetSidebarTheme,
    onSetHeaderTheme,
    onSetActiveAccent,
    onToggleSidebarCollapsed,
    onReset,
}: CustomizerDrawerProps) {
    const [open, setOpen] = useState(false);
    const backdropPresence = useAnimatedPresence(open, 250);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-label="Pengaturan Tampilan"
                className={`spmb-fixed-right fixed top-[200px] right-0 z-40 flex h-[48px] w-[48px] cursor-pointer items-center justify-center rounded-l-full bg-[#01a9ac] text-white shadow-lg transition-[transform,opacity,background-color] duration-300 ease-in-out hover:bg-[#018e91] sm:h-[52px] sm:w-[52px] ${
                    open ? 'pointer-events-none translate-x-full opacity-0' : 'translate-x-0 opacity-100'
                }`}
            >
                <Settings className="spmb-spin-gear h-5 w-5" />
            </button>

            {backdropPresence.mounted && (
                <div
                    className={`fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] transition-opacity duration-300 sm:hidden ${
                        backdropPresence.isVisible ? 'opacity-100' : 'opacity-0'
                    }`}
                    onClick={() => setOpen(false)}
                />
            )}

            <aside
                aria-label="Pengaturan Tampilan"
                className={`spmb-fixed-right fixed top-[58px] right-0 z-40 flex h-[calc(100vh-58px)] w-[360px] max-w-[90vw] flex-col border-l-2 border-[#303549]/30 bg-[var(--surface-card)] text-[var(--text-primary)] shadow-2xl transition-transform duration-500 ease-in-out ${
                    open ? 'translate-x-0' : 'translate-x-full'
                }`}
            >
                <div className="flex items-center justify-between border-b border-[var(--border-default)] px-5 py-4">
                    <div>
                        <h6 className="m-0 text-[15px] font-semibold text-[var(--text-heading)]">
                            Pengaturan Tampilan
                        </h6>
                        <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                            Preferensi tema dan tata letak panel
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setOpen(false)}
                        className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[#fe5d70]"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <OverlayScrollArea
                    tone={resolvedTheme === 'dark' ? 'dark' : 'light'}
                    idleHideMs={950}
                    contentClassName="space-y-6 p-5"
                >
                    {globalEnforced && (
                        <div className="rounded-[4px] border-l-4 border-[#fe9365] bg-[#fe9365]/10 px-3.5 py-2.5 text-[12px]">
                            <strong className="block text-[#fe9365]">Tema Ditetapkan oleh Sekolah</strong>
                            Tampilan saat ini ditetapkan ke mode{' '}
                            <strong>{globalMode === 'dark' ? 'Gelap' : 'Terang'}</strong> melalui Pengaturan.
                        </div>
                    )}

                    {/* Independent Theme Override Switch */}
                    <div className="rounded-[5px] border border-[var(--border-default)] p-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-heading)]">
                                    {config.forceMode || globalEnforced ? (
                                        <Lock className="h-3.5 w-3.5 text-[#01a9ac]" />
                                    ) : (
                                        <Unlock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                                    )}
                                    <span>Kunci Tema Aplikasi</span>
                                </div>
                                <p className="mt-1 mb-0 text-[12px] text-[var(--text-muted)]">
                                    Pertahankan pilihan tema aplikasi secara mandiri tanpa mengikuti pengaturan tema
                                    bawaan perangkat.
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={globalEnforced}
                                onClick={() => onSetForceMode(!config.forceMode)}
                                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                    config.forceMode || globalEnforced ? 'bg-[#01a9ac]' : 'bg-[#919aa3]/50'
                                }`}
                                role="switch"
                                aria-checked={config.forceMode || globalEnforced}
                            >
                                <span
                                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                                        config.forceMode || globalEnforced ? 'translate-x-6' : 'translate-x-1'
                                    }`}
                                />
                            </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between rounded bg-[var(--surface-canvas)] px-3 py-2 text-[12px]">
                            <span className="text-[var(--text-muted)]">Tema aktif:</span>
                            <span className="font-semibold text-[#01a9ac]">
                                {globalEnforced
                                    ? `Ditetapkan (${resolvedTheme === 'dark' ? 'Gelap' : 'Terang'})`
                                    : config.forceMode
                                      ? `Mode ${resolvedTheme === 'dark' ? 'Gelap' : 'Terang'} (Terkunci)`
                                      : `Ikuti Perangkat (${resolvedTheme === 'dark' ? 'Gelap' : 'Terang'})`}
                            </span>
                        </div>
                    </div>

                    {/* Mode Selector */}
                    <div>
                        <p className="mb-2.5 text-[12px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                            Pilih Mode Tema
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                            <button
                                type="button"
                                disabled={globalEnforced}
                                onClick={() => onSetMode('light')}
                                className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-[4px] border px-2 py-3 text-[12px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                                    config.mode === 'light' && config.forceMode
                                        ? 'border-[#01a9ac] bg-[#01a9ac]/10 text-[#01a9ac]'
                                        : 'border-[var(--border-default)] text-[var(--text-primary)] hover:border-[#01a9ac]'
                                }`}
                            >
                                <Sun className="h-4 w-4" />
                                <span>Terang</span>
                                <span className="text-[10px] font-normal opacity-75">Tetap</span>
                            </button>

                            <button
                                type="button"
                                disabled={globalEnforced}
                                onClick={() => onSetMode('dark')}
                                className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-[4px] border px-2 py-3 text-[12px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                                    config.mode === 'dark' && config.forceMode
                                        ? 'border-[#01a9ac] bg-[#01a9ac]/10 text-[#01a9ac]'
                                        : 'border-[var(--border-default)] text-[var(--text-primary)] hover:border-[#01a9ac]'
                                }`}
                            >
                                <Moon className="h-4 w-4" />
                                <span>Gelap</span>
                                <span className="text-[10px] font-normal opacity-75">Tetap</span>
                            </button>

                            <button
                                type="button"
                                disabled={globalEnforced}
                                onClick={() => onSetMode('system')}
                                className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-[4px] border px-2 py-3 text-[12px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                                    !config.forceMode && config.mode === 'system'
                                        ? 'border-[#01a9ac] bg-[#01a9ac]/10 text-[#01a9ac]'
                                        : 'border-[var(--border-default)] text-[var(--text-primary)] hover:border-[#01a9ac]'
                                }`}
                            >
                                <Monitor className="h-4 w-4" />
                                <span>Perangkat</span>
                                <span className="text-[10px] font-normal opacity-75">Otomatis</span>
                            </button>
                        </div>
                    </div>

                    {/* Sidebar Style */}
                    <div>
                        <p className="mb-2.5 text-[12px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                            Tema Sidebar
                        </p>
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => onSetSidebarTheme('dark')}
                                className={`flex cursor-pointer items-center justify-center gap-2 rounded-[4px] border px-3 py-2.5 text-[13px] font-semibold ${
                                    config.sidebarTheme === 'dark'
                                        ? 'border-[#01a9ac] bg-[#404E67] text-white'
                                        : 'border-[var(--border-default)] text-[var(--text-primary)]'
                                }`}
                            >
                                <span className="h-3 w-3 rounded-full bg-[#404E67] ring-1 ring-white/50" />
                                Gelap
                            </button>
                            <button
                                type="button"
                                onClick={() => onSetSidebarTheme('light')}
                                className={`flex cursor-pointer items-center justify-center gap-2 rounded-[4px] border px-3 py-2.5 text-[13px] font-semibold ${
                                    config.sidebarTheme === 'light'
                                        ? 'border-[#01a9ac] bg-[#01a9ac]/10 text-[#01a9ac]'
                                        : 'border-[var(--border-default)] text-[var(--text-primary)]'
                                }`}
                            >
                                <span className="h-3 w-3 rounded-full border border-slate-300 bg-white" />
                                Terang
                            </button>
                        </div>
                    </div>

                    {/* Navbar Header Theme */}
                    <div>
                        <p className="mb-2.5 text-[12px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                            Warna Bilah Atas
                        </p>
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => onSetHeaderTheme('light')}
                                className={`cursor-pointer rounded-[4px] border px-3 py-2 text-[13px] font-semibold ${
                                    config.headerTheme === 'light'
                                        ? 'border-[#01a9ac] bg-[#01a9ac]/10 text-[#01a9ac]'
                                        : 'border-[var(--border-default)] text-[var(--text-primary)]'
                                }`}
                            >
                                Sesuai Tema
                            </button>
                            <button
                                type="button"
                                onClick={() => onSetHeaderTheme('dark')}
                                className={`cursor-pointer rounded-[4px] border px-3 py-2 text-[13px] font-semibold ${
                                    config.headerTheme === 'dark'
                                        ? 'border-[#01a9ac] bg-[#404E67] text-white'
                                        : 'border-[var(--border-default)] text-[var(--text-primary)]'
                                }`}
                            >
                                Gelap
                            </button>
                        </div>
                    </div>

                    {/* Active Sidebar Accent Swatches */}
                    <div>
                        <p className="mb-2.5 text-[12px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                            Warna Aksen Menu Aktif
                        </p>
                        <div className="flex flex-wrap gap-2.5">
                            {ACCENT_SWATCHES.map((swatch) => (
                                <button
                                    key={swatch.value}
                                    type="button"
                                    title={swatch.label}
                                    onClick={() => onSetActiveAccent(swatch.value)}
                                    className={`h-8 w-8 cursor-pointer rounded-[4px] transition-transform hover:scale-105 ${
                                        config.activeAccent.toLowerCase() === swatch.value.toLowerCase()
                                            ? 'ring-2 ring-[#01a9ac] ring-offset-2 ring-offset-[var(--surface-card)]'
                                            : ''
                                    }`}
                                    style={{ backgroundColor: swatch.value }}
                                />
                            ))}
                        </div>
                    </div>

                    {/* Layout Toggle */}
                    <div className="flex items-center justify-between border-t border-[var(--border-default)] pt-4">
                        <div>
                            <p className="m-0 text-[13px] font-semibold text-[var(--text-heading)]">Sidebar Ringkas</p>
                            <p className="m-0 text-[12px] text-[var(--text-muted)]">
                                Tampilkan menu samping dalam mode ikon ringkas
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={onToggleSidebarCollapsed}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                config.sidebarCollapsed ? 'bg-[#01a9ac]' : 'bg-[#919aa3]/50'
                            }`}
                            role="switch"
                            aria-checked={config.sidebarCollapsed}
                        >
                            <span
                                className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                                    config.sidebarCollapsed ? 'translate-x-6' : 'translate-x-1'
                                }`}
                            />
                        </button>
                    </div>
                </OverlayScrollArea>

                <div className="border-t border-[var(--border-default)] p-4">
                    <button
                        type="button"
                        onClick={onReset}
                        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[2px] border border-[var(--border-default)] px-4 py-2 text-[13px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]"
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Kembalikan ke Bawaan
                    </button>
                </div>
            </aside>
        </>
    );
}
