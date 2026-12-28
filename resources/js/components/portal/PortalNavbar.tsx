import { Link, usePage } from '@inertiajs/react';
import {
    CalendarRange,
    GraduationCap,
    LogIn,
    Mail,
    Menu,
    Moon,
    Search,
    Sun,
    UserCheck,
    UserPlus,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { useTheme } from '../../hooks/useTheme';
import type { PortalSocialLink, SharedProps } from '../../types/spmb';
import { SocialPlatformIcon, WhatsAppIcon, buildWhatsAppUrl } from '../ui/BrandIcons';

export interface PortalNavLinkItem {
    label: string;
    href: string;
}

interface PortalNavbarProps {
    schoolName: string;
    schoolLevel: string;
    activeYearName?: string | null;
    navLinks?: PortalNavLinkItem[];
    compact?: boolean;
    topbarEnabled?: boolean;
    topbarWhatsapp?: string | null;
    topbarEmail?: string | null;
    socialLinks?: PortalSocialLink[];
    autoHide?: boolean;
    announcementEnabled?: boolean;
}

/**
 * 2-Layer modern public portal navbar:
 * - Layer 1 (Top Utility Bar): Normal document flow (scrolls away immediately on scroll; does NOT follow Layer 2)
 *   with crisp larger WhatsApp, Email, and configurable Social Media SVG icons on a balanced slate-teal background.
 * - Layer 2 (Main Glass Navbar): Sticky with smart scroll auto-hide / auto-unhide, Brand, navigation anchors,
 *   Theme Toggle, and Daftar / Masuk actions.
 * Strict privacy: NEVER displays any shortcut or reference to the admin panel.
 */
export function PortalNavbar({
    schoolName,
    schoolLevel,
    activeYearName,
    navLinks = [],
    compact = false,
    topbarEnabled = true,
    topbarWhatsapp = null,
    topbarEmail = null,
    socialLinks = [],
    autoHide = true,
    announcementEnabled = true,
}: PortalNavbarProps) {
    const { auth, school } = usePage<SharedProps>().props;
    const theme = useTheme();
    const [scrolled, setScrolled] = useState(false);
    const [hidden, setHidden] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const drawerPresence = useAnimatedPresence(mobileOpen, 220);
    const lastScrollYRef = useRef(0);
    const rafRef = useRef<number | null>(null);

    // Only applicants see a portal shortcut; admin sessions remain completely invisible on public pages.
    const isApplicant = auth.user?.user_type === 'applicant';
    const selectionEnabled = school.admission_config?.selection_module_enabled ?? false;

    const waHref = buildWhatsAppUrl(topbarWhatsapp);
    const hasTopbarContent = Boolean(waHref || topbarEmail || socialLinks.length > 0);
    const showTopbar = topbarEnabled && hasTopbarContent;

    useEffect(() => {
        if (typeof window === 'undefined') return;
        lastScrollYRef.current = window.scrollY || 0;

        const update = () => {
            rafRef.current = null;
            const currentY = Math.max(0, window.scrollY || 0);
            const delta = currentY - lastScrollYRef.current;

            setScrolled(currentY > 16);

            if (!autoHide || mobileOpen || currentY < 110) {
                setHidden(false);
            } else if (delta > 10) {
                setHidden(true);
            } else if (delta < -8) {
                setHidden(false);
            }

            if (Math.abs(delta) > 6 || currentY < 110) {
                lastScrollYRef.current = currentY;
            }
        };

        const onScroll = () => {
            if (rafRef.current !== null) return;
            rafRef.current = window.requestAnimationFrame(update);
        };

        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            window.removeEventListener('scroll', onScroll);
            if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
        };
    }, [autoHide, mobileOpen]);

    return (
        <>
            {/* Layer 1: Standalone Top Utility Contact & Social Bar (hides naturally on scroll, independent of Layer 2) */}
            {showTopbar && (
                <div className="relative z-40 border-b border-white/15 bg-gradient-to-r from-[#2c4f6b] via-[#1b6d7a] to-[#0d7c7c] text-white dark:border-white/10 dark:from-[#264259] dark:via-[#1a5866] dark:to-[#13696d]">
                    <div className="mx-auto flex min-h-[42px] max-w-7xl items-center justify-between gap-2 px-3.5 py-1.5 sm:min-h-[46px] sm:gap-4 sm:px-6 sm:py-2 lg:px-8 2xl:max-w-[1400px] 2xl:px-10">
                        {/* Left: Contact Links */}
                        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                            {waHref && topbarWhatsapp && (
                                <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-w-0 items-center gap-2 rounded-lg py-0.5 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90 sm:text-[13px]"
                                >
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xs ring-1 ring-white/25 sm:h-7 sm:w-7">
                                        <WhatsAppIcon className="h-[15px] w-[15px] sm:h-4 sm:w-4" />
                                    </span>
                                    <span className="truncate">{topbarWhatsapp}</span>
                                </a>
                            )}
                            {waHref && topbarWhatsapp && topbarEmail && (
                                <span aria-hidden="true" className="hidden h-4 w-px shrink-0 bg-white/25 sm:block" />
                            )}
                            {topbarEmail && (
                                <a
                                    href={`mailto:${topbarEmail}`}
                                    className="hidden min-w-0 items-center gap-2 rounded-lg py-0.5 text-[12.5px] font-semibold text-white/95 transition-opacity hover:opacity-90 sm:inline-flex sm:text-[13px]"
                                >
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/18 text-white ring-1 ring-white/20">
                                        <Mail className="h-4 w-4" />
                                    </span>
                                    <span className="truncate">{topbarEmail}</span>
                                </a>
                            )}
                        </div>

                        {/* Right: Social Media Vector Icons */}
                        {socialLinks.length > 0 && (
                            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                                <span className="mr-1 hidden text-[11.5px] font-semibold tracking-wider text-white/85 uppercase md:inline">
                                    Ikuti Kami
                                </span>
                                {socialLinks.map((soc, idx) => (
                                    <a
                                        key={`${soc.platform}-${idx}`}
                                        href={soc.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={soc.label || soc.platform}
                                        title={soc.label || soc.platform}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white ring-1 ring-white/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/28 hover:text-white sm:h-[34px] sm:w-[34px]"
                                    >
                                        <SocialPlatformIcon
                                            platform={soc.platform}
                                            className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]"
                                        />
                                    </a>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Layer 2: Sticky Main Glassmorphic Navigation Bar with independent auto-hide / auto-unhide */}
            <header
                className={`sticky top-0 z-40 transition-transform duration-300 ease-out will-change-transform ${
                    hidden ? '-translate-y-full' : 'translate-y-0'
                }`}
            >
                <div
                    className={`border-b transition-all duration-300 ${
                        scrolled
                            ? 'border-[var(--border-default)] bg-[var(--surface-navbar)]/95 shadow-md backdrop-blur-md'
                            : 'border-[var(--border-default)]/75 bg-[var(--surface-navbar)]/90 backdrop-blur-md'
                    }`}
                >
                    <div className="mx-auto flex h-[64px] max-w-7xl items-center justify-between gap-2 px-3.5 sm:h-[68px] sm:px-6 lg:px-8 2xl:max-w-[1400px] 2xl:px-10">
                        {/* Brand */}
                        <Link href="/" className="group flex min-w-0 items-center gap-2.5 sm:gap-3">
                            {school.school_logo_url ? (
                                <img
                                    src={school.school_logo_url}
                                    alt={schoolName}
                                    className="h-9 w-9 shrink-0 rounded-xl border border-[var(--border-default)] bg-white object-contain p-1 shadow-xs transition-transform duration-300 group-hover:scale-105 sm:h-10 sm:w-10"
                                />
                            ) : (
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#01a9ac] to-[#0ac282] text-white shadow-sm transition-transform duration-300 group-hover:scale-105 sm:h-10 sm:w-10">
                                    <GraduationCap className="h-5 w-5" />
                                </span>
                            )}
                            <div className="min-w-0">
                                <div className="truncate text-[13.5px] leading-tight font-extrabold tracking-tight text-[var(--text-heading)] sm:text-[15.5px]">
                                    {schoolName}
                                </div>
                                <div className="truncate text-[11px] font-medium text-[var(--text-muted)] sm:text-[11.5px]">
                                    {school.app_name || `Portal SPMB ${schoolLevel}`}
                                    {activeYearName ? ` · TA ${activeYearName}` : ''}
                                </div>
                            </div>
                        </Link>

                        {/* Desktop Anchor Navigation */}
                        {!compact && navLinks.length > 0 && (
                            <nav aria-label="Navigasi Portal" className="hidden items-center gap-0.5 lg:flex">
                                {navLinks.map((item) => (
                                    <a
                                        key={item.href}
                                        href={item.href}
                                        className="rounded-lg px-2.5 py-2 text-[12.5px] font-semibold text-[var(--text-primary)]/85 transition-colors hover:bg-[#01a9ac]/10 hover:text-[#01a9ac] xl:px-3 xl:text-[13px]"
                                    >
                                        {item.label}
                                    </a>
                                ))}
                            </nav>
                        )}

                        {/* Right Action Cluster */}
                        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                            {announcementEnabled ? (
                                <Link
                                    href="/cek-status"
                                    className="hidden items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] transition-all hover:border-[#01a9ac] hover:text-[#01a9ac] md:inline-flex"
                                >
                                    <Search className="h-3.5 w-3.5 text-[#01a9ac]" />
                                    <span className="xl:inline md:hidden">
                                        {selectionEnabled ? 'Cek Pengumuman' : 'Cek Status'}
                                    </span>
                                    <span className="xl:hidden">Status</span>
                                </Link>
                            ) : (
                                <a
                                    href={compact ? '/#jadwal' : '#jadwal'}
                                    className="hidden items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] transition-all hover:border-[#01a9ac] hover:text-[#01a9ac] md:inline-flex"
                                >
                                    <CalendarRange className="h-3.5 w-3.5 text-[#01a9ac]" />
                                    <span className="xl:inline md:hidden">Jadwal & Alur</span>
                                    <span className="xl:hidden">Jadwal</span>
                                </a>
                            )}

                            <button
                                type="button"
                                disabled={theme.globalEnforced}
                                onClick={theme.toggleQuickTheme}
                                aria-label="Ganti Mode Tema"
                                title={
                                    theme.resolvedTheme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'
                                }
                                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-primary)] transition-all hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:opacity-60"
                            >
                                {theme.resolvedTheme === 'dark' ? (
                                    <Moon className="h-4 w-4 text-[#2dcee3]" />
                                ) : (
                                    <Sun className="h-4 w-4 text-[#fe9365]" />
                                )}
                            </button>

                            {isApplicant ? (
                                <Link
                                    href="/portal"
                                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#01a9ac] to-[#0ac282] px-3.5 text-[12.5px] font-bold text-white shadow-sm transition-all hover:brightness-105 sm:px-4"
                                >
                                    <UserCheck className="h-4 w-4" />
                                    <span className="hidden sm:inline">Portal Pendaftar</span>
                                    <span className="sm:hidden">Portal</span>
                                </Link>
                            ) : (
                                <div className="hidden items-center gap-1.5 sm:flex">
                                    <Link
                                        href="/login"
                                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 text-[12.5px] font-semibold text-[var(--text-heading)] transition-all hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                    >
                                        <LogIn className="h-3.5 w-3.5" />
                                        <span>Masuk</span>
                                    </Link>
                                    <Link
                                        href="/daftar"
                                        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#01a9ac] to-[#0ac282] px-4 text-[12.5px] font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                                    >
                                        <UserPlus className="h-4 w-4" />
                                        <span>Daftar</span>
                                    </Link>
                                </div>
                            )}

                            {/* Mobile Menu Trigger */}
                            <button
                                type="button"
                                onClick={() => setMobileOpen((prev) => !prev)}
                                aria-label={mobileOpen ? 'Tutup Menu' : 'Buka Menu'}
                                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-heading)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] lg:hidden"
                            >
                                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                            </button>
                        </div>
                    </div>

                    {/* Mobile Drawer Menu */}
                    {drawerPresence.mounted && (
                        <div
                            className={`max-h-[calc(100vh-68px)] overflow-y-auto border-t border-[var(--border-default)] bg-[var(--surface-navbar)] px-4 pt-3 pb-5 shadow-lg transition-all duration-200 ease-out lg:hidden ${
                                drawerPresence.isVisible ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
                            }`}
                        >
                            {!compact && navLinks.length > 0 && (
                                <div className="mb-3 grid grid-cols-2 gap-1.5">
                                    {navLinks.map((item) => (
                                        <a
                                            key={item.href}
                                            href={item.href}
                                            onClick={() => setMobileOpen(false)}
                                            className="flex min-h-[42px] items-center rounded-xl border border-[var(--border-default)]/70 bg-[var(--surface-canvas)] px-3.5 py-2 text-[13px] font-semibold text-[var(--text-heading)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]"
                                        >
                                            {item.label}
                                        </a>
                                    ))}
                                </div>
                            )}

                            <div className="flex flex-col gap-2 border-t border-[var(--border-default)]/70 pt-3">
                                {announcementEnabled ? (
                                    <Link
                                        href="/cek-status"
                                        onClick={() => setMobileOpen(false)}
                                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] px-4 text-[13px] font-semibold text-[var(--text-heading)]"
                                    >
                                        <Search className="h-4 w-4 text-[#01a9ac]" />
                                        <span>
                                            {selectionEnabled ? 'Cek Status & Pengumuman' : 'Cek Status Pendaftaran'}
                                        </span>
                                    </Link>
                                ) : (
                                    <a
                                        href={compact ? '/#jadwal' : '#jadwal'}
                                        onClick={() => setMobileOpen(false)}
                                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] px-4 text-[13px] font-semibold text-[var(--text-heading)]"
                                    >
                                        <CalendarRange className="h-4 w-4 text-[#01a9ac]" />
                                        <span>Lihat Jadwal & Alur Pendaftaran</span>
                                    </a>
                                )}

                                {!isApplicant && (
                                    <div className="grid grid-cols-2 gap-2">
                                        <Link
                                            href="/login"
                                            onClick={() => setMobileOpen(false)}
                                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#01a9ac] px-3 text-[13px] font-semibold text-[#01a9ac]"
                                        >
                                            <LogIn className="h-4 w-4" />
                                            <span>Masuk</span>
                                        </Link>
                                        <Link
                                            href="/daftar"
                                            onClick={() => setMobileOpen(false)}
                                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#01a9ac] to-[#0ac282] px-3 text-[13px] font-bold text-white"
                                        >
                                            <UserPlus className="h-4 w-4" />
                                            <span>Daftar Sekarang</span>
                                        </Link>
                                    </div>
                                )}

                                {/* Mobile Contact Info Mirror */}
                                {(waHref || topbarEmail) && (
                                    <div className="mt-1 flex flex-col gap-1.5 rounded-xl bg-[var(--surface-canvas)] p-3 text-[12px] text-[var(--text-muted)]">
                                        {waHref && topbarWhatsapp && (
                                            <a
                                                href={waHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-2 font-semibold text-[var(--text-heading)]"
                                            >
                                                <WhatsAppIcon className="h-4 w-4 shrink-0 text-[#25D366]" />
                                                <span>{topbarWhatsapp}</span>
                                            </a>
                                        )}
                                        {topbarEmail && (
                                            <a
                                                href={`mailto:${topbarEmail}`}
                                                className="inline-flex items-center gap-2 truncate"
                                            >
                                                <Mail className="h-4 w-4 shrink-0 text-[#01a9ac]" />
                                                <span className="truncate">{topbarEmail}</span>
                                            </a>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </header>
        </>
    );
}
