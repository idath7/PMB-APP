import { Head, Link, usePage } from '@inertiajs/react';
import {
    Award,
    Bell,
    BookOpen,
    CalendarRange,
    CheckCircle2,
    ChevronDown,
    ClipboardList,
    CreditCard,
    Database,
    FileSpreadsheet,
    Globe,
    GraduationCap,
    Grid3X3,
    History,
    KeyRound,
    LayoutDashboard,
    ListChecks,
    LogOut,
    Maximize2,
    Menu,
    Minimize2,
    Moon,
    Search,
    Settings,
    Sliders,
    Sun,
    Tag,
    ToggleLeft,
    ToggleRight,
    User as UserIcon,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AdminEngineFooter } from '../components/adminty/AdminEngineFooter';
import { CustomizerDrawer } from '../components/adminty/CustomizerDrawer';
import { RecentViewsDropdown } from '../components/adminty/RecentViewsDropdown';
import { ChangelogModal } from '../components/ui/ChangelogModal';
import { ControlledNotificationBellDropdown } from '../components/ui/NotificationBellDropdown';
import { OverlayScrollArea } from '../components/ui/OverlayScrollArea';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { findSavedUrlForBasePath, useSyncedLastViewState } from '../hooks/useLastViewQuery';
import { useNotificationBell } from '../hooks/useNotificationBell';
import { usePermission } from '../hooks/usePermission';
import { clearScrollMemory, useScrollMemory } from '../hooks/useScrollMemory';
import { useTheme } from '../hooks/useTheme';
import type { SharedProps } from '../types/spmb';

interface AdmintyLayoutProps {
    title?: string;
    children: ReactNode;
}

interface NavItem {
    label: string;
    href?: string;
    icon: ReactNode;
    permission?: string;
    badge?: string;
    badgeClass?: string;
    upcoming?: boolean;
}

interface NavSection {
    caption: string;
    items: NavItem[];
}

export function AdmintyLayout({ title, children }: AdmintyLayoutProps) {
    const page = usePage<SharedProps>();
    const { school, name, appVersion, changelog, notificationsSummary, lastViewUrl, lastWorkingView, recentViews } =
        page.props;
    const { user, roles, isSuperAdmin, can } = usePermission();
    const theme = useTheme();
    const notifBell = useNotificationBell('admin', notificationsSummary?.unread_count ?? 0, Boolean(user));
    const syncedLastView = useSyncedLastViewState(lastViewUrl, lastWorkingView, recentViews);

    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [notifCloseSignal, setNotifCloseSignal] = useState(0);
    const [recentCloseSignal, setRecentCloseSignal] = useState(0);
    const [profileOpen, setProfileOpen] = useState(false);
    const [changelogOpen, setChangelogOpen] = useState(false);
    const [hasToggledSidebar, setHasToggledSidebar] = useState(false);

    useScrollMemory(page.url, Boolean(user));

    const dropdownRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const profilePresence = useAnimatedPresence(profileOpen, 220);
    const mobileBackdropPresence = useAnimatedPresence(mobileMenuOpen, 260);

    // Keep browser favicon synced with uploaded App Logo (100% local)
    useEffect(() => {
        if (typeof document === 'undefined' || !school.app_logo_url) return;
        let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
        if (!link) {
            link = document.createElement('link');
            link.rel = 'icon';
            document.head.appendChild(link);
        }
        link.href = school.app_logo_url;
    }, [school.app_logo_url]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setProfileOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    function toggleFullscreen() {
        if (typeof document === 'undefined') return;
        if (!document.fullscreenElement) {
            void document.documentElement.requestFullscreen().then(() => setIsFullscreen(true));
        } else {
            void document.exitFullscreen().then(() => setIsFullscreen(false));
        }
    }

    const currentUrl = page.url.split('?')[0];
    const collapsed = theme.config.sidebarCollapsed;
    const isLightSidebar = theme.config.sidebarTheme === 'light' && theme.resolvedTheme === 'light';
    const isDarkHeader = theme.config.headerTheme === 'dark' && theme.resolvedTheme === 'light';
    const admissionCfg = school.admission_config;
    const selectionEnabled = admissionCfg?.selection_module_enabled ?? false;
    const reregistrationEnabled = admissionCfg?.reregistration_module_enabled ?? true;
    const majorSelectionEnabled = admissionCfg?.major_selection_enabled ?? true;

    const navSections: NavSection[] = [
        {
            caption: 'Navigasi Utama',
            items: [
                {
                    label: 'Dashboard SPMB',
                    href: '/admin',
                    icon: <LayoutDashboard className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'dashboard.view',
                },
            ],
        },
        {
            caption: 'Master SPMB',
            items: [
                {
                    label: 'Tapel & Gelombang',
                    href: '/admin/academic',
                    icon: <CalendarRange className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'academic.manage',
                },
                ...(majorSelectionEnabled
                    ? [
                          {
                              label: 'Jurusan / Peminatan',
                              href: '/admin/majors',
                              icon: <BookOpen className="h-4 w-4" strokeWidth={1.75} />,
                              permission: 'majors.manage',
                          },
                      ]
                    : []),
                {
                    label: selectionEnabled ? 'Jalur, Syarat & Bobot' : 'Jalur & Syarat Berkas',
                    href: '/admin/tracks',
                    icon: <Sliders className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'tracks.manage',
                },
                ...(selectionEnabled
                    ? [
                          {
                              label: 'Matriks Kuota',
                              href: '/admin/quotas',
                              icon: <Grid3X3 className="h-4 w-4" strokeWidth={1.75} />,
                              permission: 'tracks.manage',
                          },
                      ]
                    : []),
                {
                    label: 'Kelola Formulir',
                    href: '/admin/form-fields',
                    icon: <ListChecks className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'form_fields.manage',
                },
            ],
        },
        {
            caption: 'Operasional SPMB',
            items: [
                {
                    label: 'Input Siswa Manual',
                    href: '/admin/registrations/create',
                    icon: <UserPlus className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'registrations.create',
                },
                {
                    label: 'Data Pendaftar',
                    href: '/admin/registrations',
                    icon: <ClipboardList className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'registrations.view',
                },
                ...(selectionEnabled
                    ? [
                          {
                              label: 'Seleksi & Perangkingan',
                              href: '/admin/selection',
                              icon: <GraduationCap className="h-4 w-4" strokeWidth={1.75} />,
                              permission: 'selection.simulate',
                          },
                      ]
                    : []),
                {
                    label: 'Murid Diterima',
                    href: '/admin/accepted',
                    icon: <Award className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'registrations.view',
                },
                ...(reregistrationEnabled
                    ? [
                          {
                              label: 'Daftar Ulang',
                              href: '/admin/reregistrations',
                              icon: <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />,
                              permission: 'reregistrations.manage',
                          },
                      ]
                    : []),
                ...(school.payment_module_enabled
                    ? [
                          {
                              label: 'Pembayaran',
                              href: '/admin/payments',
                              icon: <CreditCard className="h-4 w-4" strokeWidth={1.75} />,
                              permission: 'payments.view',
                          },
                      ]
                    : []),
                {
                    label: 'Laporan Excel & PDF',
                    href: '/admin/reports',
                    icon: <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'registrations.export',
                },
            ],
        },
        {
            caption: 'Pengaturan & Akses',
            items: [
                {
                    label: 'Kelola Halaman Portal',
                    href: '/admin/portal-manager',
                    icon: <Globe className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'portal.manage',
                },
                {
                    label: 'Akun Panitia',
                    href: '/admin/admins',
                    icon: <Users className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'admins.manage',
                },
                {
                    label: 'Role & Hak Akses',
                    href: '/admin/roles',
                    icon: <KeyRound className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'rbac.manage',
                },
                {
                    label: 'Pengaturan',
                    href: '/admin/settings',
                    icon: <Settings className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'settings.manage',
                },
                {
                    label: 'Pusat Notifikasi',
                    href: '/admin/notifications',
                    icon: <Bell className="h-4 w-4" strokeWidth={1.75} />,
                    badge:
                        notifBell.unreadCount > 0
                            ? notifBell.unreadCount > 99
                                ? '99+'
                                : String(notifBell.unreadCount)
                            : undefined,
                    badgeClass: 'bg-[#fe5d70]',
                },
                {
                    label: 'Backup & Restore',
                    href: '/admin/backups',
                    icon: <Database className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'backups.manage',
                },
                {
                    label: 'Riwayat Aktivitas',
                    href: '/admin/audit-logs',
                    icon: <History className="h-4 w-4" strokeWidth={1.75} />,
                    permission: 'audit.view',
                },
            ],
        },
    ];

    const primaryRoleLabel = isSuperAdmin ? 'Super Admin' : (roles[0]?.name ?? 'Admin Panitia');

    const initials = (user?.name ?? 'AD')
        .split(' ')
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');

    const isActiveRoute = (href?: string) => {
        if (!href) return false;
        if (href === '/admin') return currentUrl === '/admin';
        if (href === '/admin/registrations/create') return currentUrl === '/admin/registrations/create';
        if (href === '/admin/registrations') {
            return (
                currentUrl === '/admin/registrations' ||
                (currentUrl.startsWith('/admin/registrations/') && currentUrl !== '/admin/registrations/create')
            );
        }
        return currentUrl.startsWith(href);
    };

    const sidebarWidthClass = collapsed ? 'lg:w-[80px]' : 'lg:w-[240px]';
    const contentOffsetClass = collapsed ? 'lg:pl-[80px]' : 'lg:pl-[240px]';
    const sidebarMotionClass = hasToggledSidebar ? 'transition-[width,transform] duration-300 ease-in-out' : '';
    const mainMotionClass = hasToggledSidebar ? 'transition-[padding] duration-300 ease-in-out' : '';

    return (
        <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
            {title && <Head title={`${title} — ${name}`} />}

            {/* Top Navbar — Exact Adminty 58px fixed bar */}
            <header
                className={`spmb-fixed-bar fixed top-0 left-0 z-40 flex h-[58px] w-full items-center transition-colors ${
                    isDarkHeader ? 'bg-[#404E67] text-white' : 'bg-[var(--surface-navbar)] text-[var(--text-navbar)]'
                }`}
                style={{ boxShadow: 'var(--shadow-navbar)' }}
            >
                {/* Brand / Logo Block — Exact Adminty 240px x 58px #404E67 */}
                <div
                    className={`relative flex h-[58px] w-full shrink-0 items-center justify-between px-4 lg:justify-start ${sidebarMotionClass} ${sidebarWidthClass} ${
                        isLightSidebar
                            ? 'border-r border-[var(--border-default)] bg-white text-[#404E67]'
                            : 'bg-[var(--surface-logo)] text-white'
                    }`}
                >
                    <button
                        type="button"
                        onClick={() => setMobileMenuOpen((prev) => !prev)}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded lg:hidden"
                        aria-label="Toggle Menu Mobile"
                    >
                        <Menu className="h-5 w-5" />
                    </button>

                    <Link href="/admin" prefetch className="flex min-w-0 items-center gap-2.5 overflow-hidden">
                        {school.app_logo_url ? (
                            <img
                                src={school.app_logo_url}
                                alt={school.app_name || 'Logo Aplikasi SPMB'}
                                className="h-8 w-8 shrink-0 rounded-[4px] bg-white/95 object-contain p-0.5 shadow-sm"
                            />
                        ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#01a9ac] text-white shadow-sm">
                                <GraduationCap className="h-4 w-4" strokeWidth={2} />
                            </span>
                        )}
                        {!collapsed && (
                            <div className="min-w-0">
                                <div className="truncate text-[14px] leading-tight font-bold tracking-wide">
                                    {school.app_name || `SPMB ${school.school_level}`}
                                </div>
                                <div className="truncate text-[11px] opacity-75">{school.school_name}</div>
                            </div>
                        )}
                    </Link>

                    {/* Mobile Quick Actions (Bell + Profile + Theme + Logout) */}
                    <div className="flex items-center gap-1.5 lg:hidden">
                        <ControlledNotificationBellDropdown
                            audience="admin"
                            bell={notifBell}
                            buttonClassName="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] border border-white/20 text-current transition-colors hover:bg-white/10"
                        />
                        <Link
                            href="/admin/profile"
                            onClick={() => setMobileMenuOpen(false)}
                            aria-label="Profil Saya"
                            title="Profil Saya"
                            className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-[4px] border border-white/20 bg-[#01a9ac] text-[11px] font-bold text-white"
                        >
                            {user?.avatar_url ? (
                                <img src={user.avatar_url} alt={user.name} className="h-full w-full object-cover" />
                            ) : (
                                <span>{initials}</span>
                            )}
                        </Link>
                        <button
                            type="button"
                            disabled={theme.globalEnforced}
                            onClick={theme.toggleQuickTheme}
                            aria-label="Ganti Mode Tema"
                            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] border border-white/20 text-current transition-colors hover:bg-white/10 disabled:opacity-50"
                        >
                            {theme.resolvedTheme === 'dark' ? (
                                <Moon className="h-4 w-4 text-[#2dcee3]" />
                            ) : (
                                <Sun className="h-4 w-4 text-[#fe9365]" />
                            )}
                        </button>
                        <Link
                            href="/admin/logout"
                            method="post"
                            as="button"
                            onClick={() => clearScrollMemory()}
                            aria-label="Keluar"
                            title="Keluar"
                            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] bg-[#fe5d70]/20 text-[#fe5d70] hover:bg-[#fe5d70] hover:text-white"
                        >
                            <LogOut className="h-4 w-4" />
                        </Link>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            setHasToggledSidebar(true);
                            theme.toggleSidebarCollapsed();
                        }}
                        className="hidden cursor-pointer rounded-full p-1.5 transition-opacity hover:opacity-80 lg:absolute lg:right-2 lg:flex"
                        title={collapsed ? 'Lebarkan Sidebar' : 'Ciutkan Sidebar'}
                    >
                        {collapsed ? <ToggleLeft className="h-5 w-5" /> : <ToggleRight className="h-5 w-5" />}
                    </button>
                </div>

                {/* Navbar Inner Right Area */}
                <div className="hidden flex-1 items-center justify-between px-5 lg:flex">
                    {/* Left Controls: Adminty Morph Search (smooth 350ms width expand) + Fullscreen */}
                    <div className="flex items-center gap-4">
                        <div
                            className={`flex items-center rounded-full border transition-all duration-300 ease-in-out ${
                                searchOpen
                                    ? 'border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-1 shadow-xs'
                                    : 'border-transparent bg-transparent px-0 py-1'
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchOpen(false);
                                    setSearchTerm('');
                                }}
                                aria-label="Tutup Pencarian"
                                className={`cursor-pointer overflow-hidden text-[var(--text-muted)] transition-all duration-300 ease-in-out hover:text-[#fe5d70] ${
                                    searchOpen ? 'mr-1.5 w-4 opacity-100' : 'pointer-events-none mr-0 w-0 opacity-0'
                                }`}
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                            <input
                                ref={searchInputRef}
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        setSearchOpen(false);
                                        setSearchTerm('');
                                    }
                                }}
                                placeholder="Cari menu panel..."
                                tabIndex={searchOpen ? 0 : -1}
                                className={`bg-transparent text-[13px] text-[var(--text-primary)] transition-all duration-300 ease-in-out outline-none ${
                                    searchOpen ? 'w-[195px] opacity-100' : 'pointer-events-none w-0 opacity-0'
                                }`}
                            />
                            <button
                                type="button"
                                onClick={() => {
                                    if (!searchOpen) {
                                        setSearchOpen(true);
                                        window.setTimeout(() => searchInputRef.current?.focus(), 120);
                                    } else {
                                        searchInputRef.current?.focus();
                                    }
                                }}
                                className={`cursor-pointer rounded p-1 transition-colors duration-300 ${
                                    searchOpen ? 'text-[#01a9ac]' : 'hover:text-[#01a9ac]'
                                }`}
                                title="Pencarian Menu Cepat"
                            >
                                <Search className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={toggleFullscreen}
                            className="cursor-pointer rounded p-1.5 transition-colors hover:text-[#01a9ac]"
                            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                        >
                            {isFullscreen ? (
                                <Minimize2 className="h-4 w-4" strokeWidth={1.75} />
                            ) : (
                                <Maximize2 className="h-4 w-4" strokeWidth={1.75} />
                            )}
                        </button>
                    </div>

                    {/* Right Controls: Theme Switcher + Notifications + User Profile */}
                    <div ref={dropdownRef} className="flex items-center gap-5">
                        <button
                            type="button"
                            disabled={theme.globalEnforced}
                            onClick={theme.toggleQuickTheme}
                            aria-label="Ganti Mode Tema"
                            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--border-default)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:cursor-not-allowed disabled:opacity-60"
                            title={
                                theme.globalEnforced
                                    ? 'Tema ditetapkan oleh pengaturan sekolah'
                                    : theme.resolvedTheme === 'dark'
                                      ? 'Beralih ke Mode Terang'
                                      : 'Beralih ke Mode Gelap'
                            }
                        >
                            {theme.resolvedTheme === 'dark' ? (
                                <Moon className="h-4 w-4 text-[#2dcee3]" />
                            ) : (
                                <Sun className="h-4 w-4 text-[#fe9365]" />
                            )}
                        </button>

                        {/* Recent Views / Terakhir Dilihat Dropdown */}
                        <RecentViewsDropdown
                            recentViews={syncedLastView.recentViews}
                            currentFullUrl={page.url}
                            externalCloseSignal={recentCloseSignal}
                            onOpenChange={(open) => {
                                if (open) {
                                    setProfileOpen(false);
                                    setNotifCloseSignal((n) => n + 1);
                                }
                            }}
                        />

                        {/* Notification Bell (shared live stream) */}
                        <ControlledNotificationBellDropdown
                            audience="admin"
                            bell={notifBell}
                            externalCloseSignal={notifCloseSignal}
                            onOpenChange={(open) => {
                                if (open) {
                                    setProfileOpen(false);
                                    setRecentCloseSignal((n) => n + 1);
                                }
                            }}
                        />

                        {/* User Profile Dropdown */}
                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => {
                                    setProfileOpen((prev) => !prev);
                                    setNotifCloseSignal((n) => n + 1);
                                    setRecentCloseSignal((n) => n + 1);
                                }}
                                className="flex cursor-pointer items-center gap-2.5"
                            >
                                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-[6px] bg-[#01a9ac] text-[13px] font-bold text-white shadow-xs">
                                    {user?.avatar_url ? (
                                        <img
                                            src={user.avatar_url}
                                            alt={user.name}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        initials
                                    )}
                                </span>
                                <div className="text-left leading-tight">
                                    <div className="text-[13px] font-semibold">{user?.name ?? 'Admin'}</div>
                                    <div className="text-[11px] opacity-75">{primaryRoleLabel}</div>
                                </div>
                                <ChevronDown
                                    className={`h-3.5 w-3.5 opacity-75 transition-transform duration-150 ${
                                        profileOpen ? 'rotate-180' : ''
                                    }`}
                                />
                            </button>

                            {profilePresence.mounted && (
                                <div
                                    className={`absolute top-[46px] right-0 z-50 w-[220px] origin-top-right rounded-[4px] bg-[var(--surface-dropdown)] py-1.5 text-[var(--text-primary)] transition-all duration-200 ease-in-out ${
                                        profilePresence.isVisible
                                            ? 'translate-y-0 scale-100 opacity-100'
                                            : '-translate-y-2 scale-[0.97] opacity-0'
                                    }`}
                                    style={{ boxShadow: 'var(--shadow-dropdown)' }}
                                >
                                    <div className="border-b border-[var(--border-default)] px-4 py-2.5">
                                        <p className="m-0 truncate text-[13px] font-semibold">{user?.name}</p>
                                        <p className="m-0 truncate text-[11px] text-[var(--text-muted)]">
                                            {user?.email}
                                        </p>
                                    </div>
                                    <Link
                                        href="/admin/profile"
                                        onClick={() => setProfileOpen(false)}
                                        className="flex items-center gap-3 px-4 py-2.5 text-[13px] transition-colors hover:bg-black/5 hover:text-[#01a9ac] dark:hover:bg-white/5"
                                    >
                                        <UserIcon className="h-4 w-4" />
                                        <span>Profil Saya</span>
                                    </Link>
                                    <a
                                        href="/"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() => setProfileOpen(false)}
                                        className="flex items-center gap-3 px-4 py-2.5 text-[13px] transition-colors hover:bg-black/5 hover:text-[#01a9ac] dark:hover:bg-white/5"
                                    >
                                        <Globe className="h-4 w-4" />
                                        <span>Lihat Portal Publik</span>
                                    </a>
                                    {can('settings.manage') && (
                                        <Link
                                            href="/admin/settings"
                                            onClick={() => setProfileOpen(false)}
                                            className="flex items-center gap-3 px-4 py-2.5 text-[13px] transition-colors hover:bg-black/5 hover:text-[#01a9ac] dark:hover:bg-white/5"
                                        >
                                            <Settings className="h-4 w-4" />
                                            <span>Pengaturan</span>
                                        </Link>
                                    )}
                                    {can('audit.view') && (
                                        <Link
                                            href="/admin/audit-logs"
                                            onClick={() => setProfileOpen(false)}
                                            className="flex items-center gap-3 px-4 py-2.5 text-[13px] transition-colors hover:bg-black/5 hover:text-[#01a9ac] dark:hover:bg-white/5"
                                        >
                                            <History className="h-4 w-4" />
                                            <span>Riwayat Aktivitas</span>
                                        </Link>
                                    )}
                                    <Link
                                        href="/admin/logout"
                                        method="post"
                                        as="button"
                                        onClick={() => {
                                            clearScrollMemory();
                                            setProfileOpen(false);
                                        }}
                                        className="flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[13px] text-[#fe5d70] transition-colors hover:bg-[#fe5d70]/10"
                                    >
                                        <LogOut className="h-4 w-4" />
                                        <span>Keluar</span>
                                    </Link>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            {/* Animated Mobile Backdrop (Adminty 300ms linear opacity) */}
            {mobileBackdropPresence.mounted && (
                <div
                    className={`fixed inset-0 z-30 bg-black/35 backdrop-blur-[1px] transition-opacity duration-300 ease-in-out lg:hidden ${
                        mobileBackdropPresence.isVisible ? 'opacity-100' : 'opacity-0'
                    }`}
                    onClick={() => setMobileMenuOpen(false)}
                />
            )}

            {/* Left Sidebar — Persistent across all Admin navigations */}
            <aside
                className={`fixed top-[58px] left-0 z-30 flex h-[calc(100vh-58px)] w-[240px] flex-col transition-transform duration-300 ease-in-out ${sidebarMotionClass} ${sidebarWidthClass} ${
                    mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
                } ${
                    isLightSidebar
                        ? 'border-r border-[var(--border-default)] bg-white text-[#404E67]'
                        : 'bg-[var(--surface-sidebar)] text-[var(--text-sidebar)]'
                }`}
                style={{ boxShadow: '0 0 11px rgba(0, 0, 0, 0.13)' }}
            >
                {/* Mobile User Summary Header inside Drawer */}
                <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3 lg:hidden">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-[#01a9ac] text-[13px] font-bold text-white shadow-xs">
                        {user?.avatar_url ? (
                            <img src={user.avatar_url} alt={user.name} className="h-full w-full object-cover" />
                        ) : (
                            initials
                        )}
                    </span>
                    <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold">{user?.name ?? 'Admin'}</div>
                        <div className="truncate text-[11px] opacity-75">{primaryRoleLabel}</div>
                    </div>
                </div>

                {/* Mobile Quick Recent Views Strip inside Drawer */}
                {syncedLastView.recentViews.filter((item) => item.url !== page.url).length > 0 && (
                    <div
                        className={`border-b px-4 py-2.5 lg:hidden ${
                            isLightSidebar ? 'border-[var(--border-default)]' : 'border-white/10'
                        }`}
                    >
                        <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold tracking-[0.06em] uppercase opacity-70">
                            <History className="h-3 w-3 text-[#01a9ac]" />
                            <span>Terakhir Dilihat</span>
                        </div>
                        <div className="space-y-1">
                            {syncedLastView.recentViews
                                .filter((item) => item.url !== page.url)
                                .slice(0, 3)
                                .map((item) => (
                                    <Link
                                        key={`mob-recent-${item.base_path}`}
                                        href={item.url}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className={`block truncate rounded-[3px] px-2 py-1 text-[12px] font-medium transition-colors ${
                                            isLightSidebar
                                                ? 'bg-[#f6f7fb] text-[#404E67] hover:text-[#01a9ac]'
                                                : 'bg-white/[0.06] text-white/90 hover:bg-white/[0.12]'
                                        }`}
                                    >
                                        {item.label}
                                    </Link>
                                ))}
                        </div>
                    </div>
                )}

                {/* Adminty-style slim auto-hide overlay scrollbar (0px width shift on menu items) */}
                <OverlayScrollArea
                    as="nav"
                    tone={isLightSidebar ? 'light' : 'dark'}
                    idleHideMs={950}
                    contentClassName="pb-6"
                >
                    {navSections.map((section) => {
                        const visibleItems = section.items.filter(
                            (item) =>
                                (!item.permission || can(item.permission)) &&
                                (!searchTerm.trim() ||
                                    item.label.toLowerCase().includes(searchTerm.trim().toLowerCase())),
                        );

                        if (visibleItems.length === 0) {
                            return null;
                        }

                        return (
                            <div key={section.caption}>
                                {!collapsed && (
                                    <div className="px-5 pt-6 pb-2 text-[13px] font-normal tracking-[1px] text-[var(--text-sidebar-caption)] transition-opacity duration-300">
                                        {section.caption}
                                    </div>
                                )}
                                <ul className="m-0 list-none p-0">
                                    {visibleItems.map((item) => {
                                        const active = isActiveRoute(item.href);
                                        const innerContent = (
                                            <>
                                                <span
                                                    className={`absolute top-0 left-0 h-full w-[3px] origin-center transition-all duration-300 ease-in-out ${
                                                        active ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'
                                                    }`}
                                                    style={{ backgroundColor: theme.config.activeAccent }}
                                                />
                                                <span
                                                    className={`inline-flex h-[26px] w-[23px] shrink-0 items-center justify-center transition-all duration-300 ease-in-out group-hover:translate-x-[2px] ${
                                                        active
                                                            ? ''
                                                            : isLightSidebar
                                                              ? 'text-[#505458] group-hover:text-[#01a9ac]'
                                                              : 'text-[var(--text-sidebar-icon)] group-hover:text-white'
                                                    }`}
                                                    style={active ? { color: theme.config.activeAccent } : undefined}
                                                >
                                                    {item.icon}
                                                </span>
                                                {!collapsed && (
                                                    <>
                                                        <span
                                                            className={`flex-1 truncate text-[14px] transition-all duration-300 ease-in-out group-hover:translate-x-[2px] ${
                                                                active ? 'font-semibold' : 'font-normal'
                                                            }`}
                                                            style={
                                                                active
                                                                    ? { color: theme.config.activeAccent }
                                                                    : undefined
                                                            }
                                                        >
                                                            {item.label}
                                                        </span>
                                                        {item.badge && (
                                                            <span
                                                                className={`rounded-[4px] px-[7px] py-[2px] text-[10px] font-semibold text-white transition-opacity duration-300 ${
                                                                    item.badgeClass ?? 'bg-[#01a9ac]'
                                                                }`}
                                                            >
                                                                {item.badge}
                                                            </span>
                                                        )}
                                                    </>
                                                )}
                                            </>
                                        );

                                        const resolvedHref =
                                            item.href && !active
                                                ? (findSavedUrlForBasePath(syncedLastView.recentViews, item.href) ??
                                                  item.href)
                                                : item.href;

                                        return (
                                            <li key={item.label} className="relative">
                                                {resolvedHref && !item.upcoming ? (
                                                    <Link
                                                        href={resolvedHref}
                                                        prefetch
                                                        onClick={() => setMobileMenuOpen(false)}
                                                        title={collapsed ? item.label : undefined}
                                                        className={`group relative flex h-[43px] items-center gap-2.5 px-[15px] transition-all duration-300 ease-in-out ${
                                                            collapsed ? 'justify-center' : ''
                                                        } ${
                                                            isLightSidebar
                                                                ? 'hover:bg-[#f6f7fb] hover:text-[#01a9ac]'
                                                                : 'hover:bg-white/[0.06] hover:text-white'
                                                        }`}
                                                    >
                                                        {innerContent}
                                                    </Link>
                                                ) : (
                                                    <div
                                                        className={`relative flex h-[43px] cursor-not-allowed items-center gap-2.5 px-[15px] opacity-60 ${
                                                            collapsed ? 'justify-center' : ''
                                                        }`}
                                                    >
                                                        {innerContent}
                                                    </div>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        );
                    })}
                </OverlayScrollArea>

                {/* Sidebar Version & Changelog Footer */}
                <div
                    className={`shrink-0 border-t px-3 py-2.5 ${
                        isLightSidebar ? 'border-[var(--border-default)]' : 'border-white/10'
                    }`}
                >
                    <button
                        type="button"
                        onClick={() => setChangelogOpen(true)}
                        title="Lihat Catatan Pembaruan Aplikasi"
                        className={`flex w-full cursor-pointer items-center rounded-[4px] px-2 py-1.5 text-[11px] transition-colors ${
                            collapsed ? 'justify-center' : 'justify-between'
                        } ${isLightSidebar ? 'hover:bg-black/5' : 'hover:bg-white/10'}`}
                    >
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                            <Tag className="h-3.5 w-3.5 text-[#01a9ac]" />
                            {!collapsed && <span>Versi v{appVersion}</span>}
                        </span>
                        {!collapsed && <span className="text-[10px] opacity-75">Riwayat</span>}
                    </button>
                </div>
            </aside>

            {/* Main Workspace Canvas — Smooth page-enter transition without unmounting shell */}
            <main className={`flex min-h-screen flex-col pt-[58px] ${mainMotionClass} ${contentOffsetClass}`}>
                <div className="flex-1 p-[10px]">
                    <div key={currentUrl} className="animate-page-enter p-3 sm:p-[1.8rem]">
                        {children}
                    </div>
                </div>
                <AdminEngineFooter
                    schoolName={school.school_name}
                    appName={school.app_name || 'Portal SPMB'}
                    appVersion={appVersion}
                    variant="panel"
                    onOpenChangelog={() => setChangelogOpen(true)}
                />
            </main>

            {/* Adminty Customizer Drawer */}
            <CustomizerDrawer
                config={theme.config}
                resolvedTheme={theme.resolvedTheme}
                globalEnforced={theme.globalEnforced}
                globalMode={theme.globalMode}
                onSetMode={theme.setMode}
                onSetForceMode={theme.setForceMode}
                onSetSidebarTheme={theme.setSidebarTheme}
                onSetHeaderTheme={theme.setHeaderTheme}
                onSetActiveAccent={theme.setActiveAccent}
                onToggleSidebarCollapsed={() => {
                    setHasToggledSidebar(true);
                    theme.toggleSidebarCollapsed();
                }}
                onReset={theme.resetDefaults}
            />

            <ChangelogModal
                open={changelogOpen}
                onClose={() => setChangelogOpen(false)}
                appVersion={appVersion}
                releases={changelog}
            />
        </div>
    );
}
