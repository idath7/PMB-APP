import { Link, router } from '@inertiajs/react';
import {
    AlertCircle,
    AlertTriangle,
    Bell,
    CheckCheck,
    CheckCircle2,
    Info,
    Loader2,
    Monitor,
    MonitorOff,
    Trash2,
    Volume2,
    VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import type { NotificationAudience } from '../../hooks/useNotificationBell';
import { useNotificationBell } from '../../hooks/useNotificationBell';
import { useDateFormat } from '../../lib/datetime';
import type { AppNotificationItem } from '../../types/spmb';

export type NotificationBellController = ReturnType<typeof useNotificationBell>;

interface BaseDropdownProps {
    audience: NotificationAudience;
    buttonClassName?: string;
    onOpenChange?: (open: boolean) => void;
    externalCloseSignal?: number;
}

interface NotificationBellDropdownProps extends BaseDropdownProps {
    initialUnread: number;
    enabled?: boolean;
}

interface ControlledBellDropdownProps extends BaseDropdownProps {
    bell: NotificationBellController;
}

function severityMeta(severity: AppNotificationItem['severity']) {
    switch (severity) {
        case 'success':
            return {
                iconBg: 'bg-[#0ac282]/15 text-[#0ac282]',
                Icon: CheckCircle2,
            };
        case 'warning':
            return {
                iconBg: 'bg-[#fe9365]/15 text-[#fe9365]',
                Icon: AlertTriangle,
            };
        case 'danger':
            return {
                iconBg: 'bg-[#fe5d70]/15 text-[#fe5d70]',
                Icon: AlertCircle,
            };
        default:
            return {
                iconBg: 'bg-[#01a9ac]/15 text-[#01a9ac]',
                Icon: Info,
            };
    }
}

export function ControlledNotificationBellDropdown({
    audience,
    bell,
    buttonClassName = '',
    onOpenChange,
    externalCloseSignal,
}: ControlledBellDropdownProps) {
    const [open, setOpen] = useState(false);
    const [tab, setTab] = useState<'all' | 'unread'>('all');
    const containerRef = useRef<HTMLDivElement>(null);
    const presence = useAnimatedPresence(open, 200);
    const { formatDateTime } = useDateFormat();

    useEffect(() => {
        if (externalCloseSignal !== undefined && externalCloseSignal > 0) {
            setOpen(false);
        }
    }, [externalCloseSignal]);

    useEffect(() => {
        if (!open) return;
        const onMouseDown = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
                onOpenChange?.(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setOpen(false);
                onOpenChange?.(false);
            }
        };
        document.addEventListener('mousedown', onMouseDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onMouseDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open, onOpenChange]);

    const visibleItems = useMemo(() => {
        if (tab === 'unread') {
            return bell.items.filter((i) => !i.is_read);
        }
        return bell.items;
    }, [bell.items, tab]);

    const handleToggle = () => {
        const next = !open;
        setOpen(next);
        onOpenChange?.(next);
        if (next) {
            void bell.refresh(false);
        }
    };

    const handleItemClick = async (item: AppNotificationItem) => {
        if (!item.is_read) {
            await bell.markRead(item.id);
        }
        setOpen(false);
        onOpenChange?.(false);
        if (item.action_url) {
            router.visit(item.action_url);
        }
    };

    const badgeText = bell.unreadCount > 99 ? '99+' : String(bell.unreadCount);

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                onClick={handleToggle}
                aria-label="Notifikasi"
                aria-expanded={open}
                title="Pusat Notifikasi"
                className={
                    buttonClassName ||
                    'relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--border-default)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]'
                }
            >
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                {bell.unreadCount > 0 && (
                    <span
                        key={bell.pulseKey}
                        className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#fe5d70] px-1 text-[10px] font-bold leading-none text-white shadow-xs"
                    >
                        {bell.pulseKey > 0 && (
                            <span className="absolute inset-0 animate-ping rounded-full bg-[#fe5d70] opacity-55" />
                        )}
                        <span className="relative">{badgeText}</span>
                    </span>
                )}
            </button>

            {presence.mounted && (
                <div
                    role="region"
                    aria-label="Daftar Notifikasi"
                    className={`fixed inset-x-3 top-[64px] z-[70] origin-top rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-dropdown)] text-[var(--text-primary)] transition-all duration-200 ease-in-out sm:absolute sm:inset-x-auto sm:top-[44px] sm:right-0 sm:w-[376px] sm:origin-top-right ${
                        presence.isVisible
                            ? 'translate-y-0 scale-100 opacity-100'
                            : '-translate-y-2 scale-[0.97] opacity-0'
                    }`}
                    style={{ boxShadow: 'var(--shadow-dropdown)' }}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2">
                            <span className="text-[14px] font-bold text-[var(--text-heading)]">Notifikasi</span>
                            <span
                                className="inline-flex items-center gap-1 rounded-[2px] bg-black/[0.04] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] dark:bg-white/[0.07]"
                                title={
                                    bell.connectionMode === 'live'
                                        ? 'Pembaruan otomatis langsung aktif'
                                        : 'Sinkronisasi otomatis berkala aktif'
                                }
                            >
                                <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                        bell.connectionMode === 'live' ? 'bg-[#0ac282]' : 'bg-[#fe9365]'
                                    }`}
                                />
                                {bell.connectionMode === 'live' ? 'Langsung' : 'Berkala'}
                            </span>
                        </div>

                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={bell.toggleSound}
                                title={bell.soundEnabled ? 'Matikan bunyi notifikasi' : 'Aktifkan bunyi notifikasi'}
                                aria-label={
                                    bell.soundEnabled ? 'Matikan bunyi notifikasi' : 'Aktifkan bunyi notifikasi'
                                }
                                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[2px] transition-colors ${
                                    bell.soundEnabled
                                        ? 'bg-[#01a9ac]/15 text-[#01a9ac]'
                                        : 'text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10'
                                }`}
                            >
                                {bell.soundEnabled ? (
                                    <Volume2 className="h-3.5 w-3.5" />
                                ) : (
                                    <VolumeX className="h-3.5 w-3.5" />
                                )}
                            </button>
                            {bell.desktopSupported && (
                                <button
                                    type="button"
                                    onClick={() => void bell.toggleDesktop()}
                                    title={
                                        bell.desktopEnabled
                                            ? 'Matikan notifikasi desktop browser'
                                            : 'Aktifkan notifikasi desktop browser'
                                    }
                                    aria-label={
                                        bell.desktopEnabled
                                            ? 'Matikan notifikasi desktop browser'
                                            : 'Aktifkan notifikasi desktop browser'
                                    }
                                    className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[2px] transition-colors ${
                                        bell.desktopEnabled
                                            ? 'bg-[#01a9ac]/15 text-[#01a9ac]'
                                            : 'text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10'
                                    }`}
                                >
                                    {bell.desktopEnabled ? (
                                        <Monitor className="h-3.5 w-3.5" />
                                    ) : (
                                        <MonitorOff className="h-3.5 w-3.5" />
                                    )}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Tabs + Mark All */}
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] px-4 py-2">
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setTab('all')}
                                className={`cursor-pointer rounded-[2px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                    tab === 'all'
                                        ? 'bg-[#01a9ac] text-white'
                                        : 'text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10'
                                }`}
                            >
                                Semua
                            </button>
                            <button
                                type="button"
                                onClick={() => setTab('unread')}
                                className={`cursor-pointer rounded-[2px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                    tab === 'unread'
                                        ? 'bg-[#01a9ac] text-white'
                                        : 'text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10'
                                }`}
                            >
                                Belum Dibaca ({bell.unreadCount})
                            </button>
                        </div>

                        {bell.unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={() => void bell.markAllRead()}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] px-1.5 py-1 text-[11px] font-semibold text-[#01a9ac] transition-colors hover:bg-[#01a9ac]/10"
                            >
                                <CheckCheck className="h-3.5 w-3.5" />
                                <span>Tandai Semua</span>
                            </button>
                        )}
                    </div>

                    {/* Items List */}
                    <div className="max-h-[340px] divide-y divide-[var(--border-default)] overflow-y-auto overscroll-contain">
                        {bell.loading && bell.items.length === 0 ? (
                            <div className="flex items-center justify-center gap-2 px-4 py-10 text-[12px] text-[var(--text-muted)]">
                                <Loader2 className="h-4 w-4 animate-spin text-[#01a9ac]" />
                                <span>Memuat notifikasi...</span>
                            </div>
                        ) : visibleItems.length === 0 ? (
                            <div className="px-4 py-10 text-center">
                                <Bell className="mx-auto mb-2 h-7 w-7 text-[var(--text-muted)] opacity-45" />
                                <p className="m-0 text-[13px] font-semibold text-[var(--text-heading)]">
                                    {tab === 'unread' ? 'Tidak ada notifikasi baru' : 'Belum ada notifikasi'}
                                </p>
                                <p className="mt-1 mb-0 text-[12px] text-[var(--text-muted)]">
                                    Pemberitahuan penting akan muncul otomatis di sini.
                                </p>
                            </div>
                        ) : (
                            visibleItems.map((item) => {
                                const meta = severityMeta(item.severity);
                                const Icon = meta.Icon;
                                return (
                                    <div
                                        key={item.id}
                                        className={`group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04] ${
                                            !item.is_read ? 'bg-[#01a9ac]/[0.05] dark:bg-[#01a9ac]/[0.09]' : ''
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => void handleItemClick(item)}
                                            className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                                        >
                                            <span
                                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] ${meta.iconBg}`}
                                            >
                                                <Icon className="h-4 w-4" />
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-1.5">
                                                    <p
                                                        className={`m-0 truncate text-[12.5px] leading-snug ${
                                                            !item.is_read
                                                                ? 'font-bold text-[var(--text-heading)]'
                                                                : 'font-semibold text-[var(--text-primary)]'
                                                        }`}
                                                    >
                                                        {item.title}
                                                    </p>
                                                    {!item.is_read && (
                                                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#01a9ac]" />
                                                    )}
                                                </div>
                                                <p className="mt-0.5 mb-0 line-clamp-2 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                                                    {item.body}
                                                </p>
                                                <p className="mt-1 mb-0 text-[10.5px] text-[var(--text-muted)] opacity-80">
                                                    {formatDateTime(item.created_at)}
                                                </p>
                                            </div>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                void bell.deleteOne(item.id);
                                            }}
                                            title="Hapus notifikasi"
                                            aria-label="Hapus notifikasi"
                                            className="mt-0.5 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[2px] text-[var(--text-muted)] opacity-70 transition-colors hover:bg-[#fe5d70]/15 hover:text-[#fe5d70] sm:opacity-0 sm:group-hover:opacity-100"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* Footer */}
                    {audience === 'admin' && (
                        <div className="border-t border-[var(--border-default)] bg-[var(--surface-card-footer)] px-4 py-2.5 text-center">
                            <Link
                                href="/admin/notifications"
                                onClick={() => {
                                    setOpen(false);
                                    onOpenChange?.(false);
                                }}
                                className="inline-flex items-center justify-center text-[12px] font-semibold text-[#01a9ac] transition-colors hover:underline"
                            >
                                Lihat Semua Notifikasi
                            </Link>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export function NotificationBellDropdown({
    audience,
    initialUnread,
    enabled = true,
    buttonClassName,
    onOpenChange,
    externalCloseSignal,
}: NotificationBellDropdownProps) {
    const bell = useNotificationBell(audience, initialUnread, enabled);
    return (
        <ControlledNotificationBellDropdown
            audience={audience}
            bell={bell}
            buttonClassName={buttonClassName}
            onOpenChange={onOpenChange}
            externalCloseSignal={externalCloseSignal}
        />
    );
}
