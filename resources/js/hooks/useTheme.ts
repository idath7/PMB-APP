import { router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import type { SharedProps, ThemeMode, ThemePreferenceState } from '../types/spmb';

const STORAGE_KEY = 'spmb_adminty_theme';

export interface LocalThemeConfig {
    mode: ThemeMode;
    forceMode: boolean;
    sidebarTheme: 'dark' | 'light';
    headerTheme: 'light' | 'dark';
    activeAccent: string;
    sidebarCollapsed: boolean;
}

function readStoredConfig(serverPref?: ThemePreferenceState, schoolDefault?: ThemeMode): LocalThemeConfig {
    const fallback: LocalThemeConfig = {
        mode: serverPref?.mode ?? schoolDefault ?? 'light',
        forceMode: serverPref?.force_mode ?? true,
        sidebarTheme: serverPref?.sidebar_theme ?? 'dark',
        headerTheme: serverPref?.header_theme ?? 'light',
        activeAccent: serverPref?.active_accent ?? '#FE8A7D',
        sidebarCollapsed: serverPref?.sidebar_collapsed ?? false,
    };

    if (typeof window === 'undefined') {
        return fallback;
    }

    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            return fallback;
        }
        const parsed = JSON.parse(raw) as Partial<LocalThemeConfig>;
        return {
            mode:
                parsed.mode === 'dark' || parsed.mode === 'system' || parsed.mode === 'light'
                    ? parsed.mode
                    : fallback.mode,
            forceMode: typeof parsed.forceMode === 'boolean' ? parsed.forceMode : fallback.forceMode,
            sidebarTheme: parsed.sidebarTheme === 'light' ? 'light' : fallback.sidebarTheme,
            headerTheme: parsed.headerTheme === 'dark' ? 'dark' : fallback.headerTheme,
            activeAccent:
                typeof parsed.activeAccent === 'string' && parsed.activeAccent.startsWith('#')
                    ? parsed.activeAccent
                    : fallback.activeAccent,
            sidebarCollapsed:
                typeof parsed.sidebarCollapsed === 'boolean' ? parsed.sidebarCollapsed : fallback.sidebarCollapsed,
        };
    } catch {
        return fallback;
    }
}

function resolveTheme(
    mode: ThemeMode,
    forceMode: boolean,
    globalEnforced: boolean,
    globalMode: ThemeMode,
): 'light' | 'dark' {
    if (globalEnforced && (globalMode === 'light' || globalMode === 'dark')) {
        return globalMode;
    }

    if (!forceMode && mode === 'system') {
        if (typeof window !== 'undefined' && window.matchMedia) {
            return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }
        return 'light';
    }

    return mode === 'dark' ? 'dark' : 'light';
}

function applyThemeToDom(resolved: 'light' | 'dark', forceMode: boolean, activeAccent: string) {
    if (typeof document === 'undefined') {
        return;
    }
    const root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-theme-forced', forceMode ? 'true' : 'false');
    root.style.setProperty('--color-adminty-active', activeAccent);

    if (resolved === 'dark') {
        root.classList.add('dark');
    } else {
        root.classList.remove('dark');
    }
}

export function useTheme() {
    const page = usePage<SharedProps>();
    const { auth, school, themePreference } = page.props;
    const isAuthenticated = Boolean(auth?.user);
    const currentPath = page.url.split('?')[0];
    const isAdminRoute = currentPath === '/admin' || currentPath.startsWith('/admin/');
    const globalEnforced = Boolean(school?.enforce_global_theme);
    const globalMode: ThemeMode = school?.default_theme_mode ?? 'light';

    const [config, setConfig] = useState<LocalThemeConfig>(() => readStoredConfig(themePreference, globalMode));
    const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
        resolveTheme(config.mode, config.forceMode, globalEnforced, globalMode),
    );

    const applyAndPersist = useCallback(
        (next: LocalThemeConfig, syncServer = true) => {
            setConfig(next);
            const resolved = resolveTheme(next.mode, next.forceMode, globalEnforced, globalMode);
            setResolvedTheme(resolved);
            applyThemeToDom(resolved, next.forceMode || globalEnforced, next.activeAccent);

            if (typeof window !== 'undefined') {
                try {
                    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
                } catch {
                    // Ignore storage quota errors in restricted browser contexts...
                }
            }

            if (syncServer && isAuthenticated) {
                router.put(
                    isAdminRoute ? '/admin/preferences/theme' : '/preferences/theme',
                    {
                        mode: next.mode,
                        force_mode: next.forceMode,
                        sidebar_theme: next.sidebarTheme,
                        header_theme: next.headerTheme,
                        active_accent: next.activeAccent,
                        sidebar_collapsed: next.sidebarCollapsed,
                    },
                    {
                        preserveScroll: true,
                        preserveState: true,
                        only: ['themePreference'],
                    },
                );
            }
        },
        [globalEnforced, globalMode, isAdminRoute, isAuthenticated],
    );

    useEffect(() => {
        const resolved = resolveTheme(config.mode, config.forceMode, globalEnforced, globalMode);
        setResolvedTheme(resolved);
        applyThemeToDom(resolved, config.forceMode || globalEnforced, config.activeAccent);

        if (globalEnforced || config.forceMode || config.mode !== 'system') {
            return;
        }

        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = (event: MediaQueryListEvent) => {
            const nextResolved = event.matches ? 'dark' : 'light';
            setResolvedTheme(nextResolved);
            applyThemeToDom(nextResolved, false, config.activeAccent);
        };

        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
    }, [config, globalEnforced, globalMode]);

    const setMode = useCallback(
        (mode: ThemeMode) => {
            const forceMode = mode === 'system' ? false : true;
            applyAndPersist({ ...config, mode, forceMode });
        },
        [applyAndPersist, config],
    );

    const setForceMode = useCallback(
        (forceMode: boolean) => {
            const mode: ThemeMode = forceMode ? resolvedTheme : 'system';
            applyAndPersist({ ...config, forceMode, mode });
        },
        [applyAndPersist, config, resolvedTheme],
    );

    const toggleQuickTheme = useCallback(() => {
        const nextMode: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
        applyAndPersist({ ...config, mode: nextMode, forceMode: true });
    }, [applyAndPersist, config, resolvedTheme]);

    const setSidebarTheme = useCallback(
        (sidebarTheme: 'dark' | 'light') => {
            applyAndPersist({ ...config, sidebarTheme });
        },
        [applyAndPersist, config],
    );

    const setHeaderTheme = useCallback(
        (headerTheme: 'light' | 'dark') => {
            applyAndPersist({ ...config, headerTheme });
        },
        [applyAndPersist, config],
    );

    const setActiveAccent = useCallback(
        (activeAccent: string) => {
            applyAndPersist({ ...config, activeAccent });
        },
        [applyAndPersist, config],
    );

    const toggleSidebarCollapsed = useCallback(() => {
        applyAndPersist({ ...config, sidebarCollapsed: !config.sidebarCollapsed });
    }, [applyAndPersist, config]);

    const resetDefaults = useCallback(() => {
        applyAndPersist({
            mode: 'light',
            forceMode: true,
            sidebarTheme: 'dark',
            headerTheme: 'light',
            activeAccent: '#FE8A7D',
            sidebarCollapsed: false,
        });
    }, [applyAndPersist]);

    return {
        config,
        resolvedTheme,
        globalEnforced,
        globalMode,
        setMode,
        setForceMode,
        toggleQuickTheme,
        setSidebarTheme,
        setHeaderTheme,
        setActiveAccent,
        toggleSidebarCollapsed,
        resetDefaults,
    };
}
