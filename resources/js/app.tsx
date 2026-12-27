import '../css/app.css';
import { createInertiaApp, router } from '@inertiajs/react';
import { BackToTopButton } from './components/ui/BackToTopButton';
import { ConfirmProvider } from './components/ui/ConfirmDialog';
import { SweetAlertProvider } from './components/ui/SweetAlertProvider';
import { ToastProvider } from './components/ui/ToastProvider';
import { AdmintyLayout } from './layouts/AdmintyLayout';

declare global {
    interface Window {
        __spmbHidePreloader?: () => void;
    }
}

function dismissInitialPreloader() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const release = () => {
        window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
                window.__spmbHidePreloader?.();
            });
        });
    };

    const fontsReady = document.fonts?.ready;
    if (fontsReady) {
        let settled = false;
        const done = () => {
            if (settled) return;
            settled = true;
            release();
        };
        void fontsReady.then(done);
        window.setTimeout(done, 350);
    } else {
        release();
    }
}

void createInertiaApp({
    serverHead: true,
    progress: {
        delay: 120,
        color: '#01a9ac',
        includeCSS: true,
        showSpinner: false,
    },
    layout: (name) => (name.startsWith('Admin/') && !name.startsWith('Admin/Auth/') ? AdmintyLayout : undefined),
    withApp: (app, { page }) => {
        const flashObj = (page as { flash?: Record<string, unknown> }).flash;
        return (
            <ToastProvider initialFlash={flashObj?.toast}>
                <SweetAlertProvider initialFlash={flashObj?.sweet_alert}>
                    <ConfirmProvider>
                        {app}
                        <BackToTopButton />
                    </ConfirmProvider>
                </SweetAlertProvider>
            </ToastProvider>
        );
    },
}).then(() => {
    dismissInitialPreloader();
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
