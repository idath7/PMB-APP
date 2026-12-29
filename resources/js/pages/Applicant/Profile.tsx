import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowLeft, GraduationCap, LogOut, Moon, Sun } from 'lucide-react';
import { ProfileEditor } from '../../components/profile/ProfileEditor';
import type { ProfileViewData } from '../../components/profile/ProfileEditor';
import { findSavedUrlForBasePath, useSyncedLastViewState } from '../../hooks/useLastViewQuery';
import { clearScrollMemory, useScrollMemory } from '../../hooks/useScrollMemory';
import { useTheme } from '../../hooks/useTheme';
import type { SharedProps } from '../../types/spmb';

export default function ApplicantProfile({ profile }: { profile: ProfileViewData }) {
    const page = usePage<SharedProps>();
    const { school, lastViewUrl, lastWorkingView, recentViews } = page.props;
    const theme = useTheme();
    const syncedLastView = useSyncedLastViewState(lastViewUrl, lastWorkingView, recentViews);
    const backToPortalHref = findSavedUrlForBasePath(syncedLastView.recentViews, '/portal') ?? '/portal';

    useScrollMemory(page.url, true);

    return (
        <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
            <Head title={`Profil Saya — ${school.school_name}`} />

            <header
                className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--surface-navbar)]"
                style={{ boxShadow: 'var(--shadow-navbar)' }}
            >
                <div className="mx-auto flex h-[58px] max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-2.5">
                        {school.app_logo_url || school.school_logo_url ? (
                            <img
                                src={(school.app_logo_url || school.school_logo_url) as string}
                                alt={school.school_name}
                                className="h-8 w-8 shrink-0 rounded-[4px] border border-[var(--border-default)] bg-white object-contain p-0.5"
                            />
                        ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#01a9ac] text-white">
                                <GraduationCap className="h-4 w-4" />
                            </span>
                        )}
                        <div className="min-w-0">
                            <div className="truncate text-[13.5px] leading-tight font-bold text-[var(--text-heading)]">
                                Profil Akun Calon Murid
                            </div>
                            <div className="truncate text-[11px] text-[var(--text-muted)]">{school.school_name}</div>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                        <Link
                            href={backToPortalHref}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] border border-[var(--border-default)] px-2.5 py-1 text-[12px] font-semibold text-[var(--text-heading)] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Kembali ke Portal</span>
                        </Link>
                        <button
                            type="button"
                            disabled={theme.globalEnforced}
                            onClick={theme.toggleQuickTheme}
                            aria-label="Ganti Mode Tema"
                            title={
                                theme.globalEnforced
                                    ? 'Tema ditetapkan oleh pengaturan sekolah'
                                    : theme.resolvedTheme === 'dark'
                                      ? 'Beralih ke Mode Terang'
                                      : 'Beralih ke Mode Gelap'
                            }
                            className="inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:opacity-60"
                        >
                            {theme.resolvedTheme === 'dark' ? (
                                <Moon className="h-4 w-4 text-[#2dcee3]" />
                            ) : (
                                <Sun className="h-4 w-4 text-[#fe9365]" />
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                clearScrollMemory();
                                router.post('/logout');
                            }}
                            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#fe5d70] px-2.5 py-1 text-[12px] font-semibold text-white hover:opacity-90"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Keluar</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="animate-page-enter mx-auto max-w-5xl px-4 py-6 sm:px-6">
                <ProfileEditor profile={profile} variant="applicant" baseUrl="/portal/profile" />
            </main>
        </div>
    );
}
