import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppModal } from './AppModal';

export type ConfirmVariant = 'danger' | 'warning' | 'primary';

export interface ConfirmOptions {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: ConfirmVariant;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

const VARIANT_STYLES: Record<
    ConfirmVariant,
    { iconBg: string; iconColor: string; buttonBg: string; Icon: typeof AlertTriangle }
> = {
    danger: {
        iconBg: 'bg-[#fe5d70]/15',
        iconColor: 'text-[#fe5d70]',
        buttonBg: 'bg-[#fe5d70] hover:opacity-90',
        Icon: AlertTriangle,
    },
    warning: {
        iconBg: 'bg-[#fe9365]/15',
        iconColor: 'text-[#fe9365]',
        buttonBg: 'bg-[#fe9365] hover:opacity-90',
        Icon: AlertTriangle,
    },
    primary: {
        iconBg: 'bg-[#01a9ac]/15',
        iconColor: 'text-[#01a9ac]',
        buttonBg: 'bg-[#01a9ac] hover:bg-[#018e91]',
        Icon: CheckCircle2,
    },
};

export function ConfirmProvider({ children }: { children: ReactNode }) {
    const [open, setOpen] = useState(false);
    const [request, setRequest] = useState<ConfirmOptions | null>(null);
    const resolverRef = useRef<((value: boolean) => void) | null>(null);

    const confirm = useCallback<ConfirmFn>((options) => {
        return new Promise<boolean>((resolve) => {
            resolverRef.current = resolve;
            setRequest(options);
            setOpen(true);
        });
    }, []);

    const settle = useCallback((result: boolean) => {
        const resolve = resolverRef.current;
        resolverRef.current = null;
        setOpen(false);
        resolve?.(result);
    }, []);

    const variant: ConfirmVariant = request?.variant ?? 'danger';
    const style = VARIANT_STYLES[variant] ?? {
        iconBg: 'bg-[#01a9ac]/15',
        iconColor: 'text-[#01a9ac]',
        buttonBg: 'bg-[#01a9ac] hover:bg-[#018e91]',
        Icon: Info,
    };
    const Icon = style.Icon;

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            <AppModal
                open={open}
                onClose={() => settle(false)}
                title={request?.title ?? 'Konfirmasi Tindakan'}
                size="sm"
                headerIcon={
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full ${style.iconBg}`}>
                        <Icon className={`h-4 w-4 ${style.iconColor}`} />
                    </span>
                }
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => settle(false)}
                            className="min-h-[38px] cursor-pointer rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-2 text-[13px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[#01a9ac]"
                        >
                            {request?.cancelLabel ?? 'Batal'}
                        </button>
                        <button
                            type="button"
                            autoFocus
                            onClick={() => settle(true)}
                            className={`min-h-[38px] cursor-pointer rounded-[2px] px-4 py-2 text-[13px] font-semibold text-white transition-colors ${style.buttonBg}`}
                        >
                            {request?.confirmLabel ?? 'Ya, Lanjutkan'}
                        </button>
                    </>
                }
            >
                <p className="m-0 text-[13.5px] leading-relaxed text-[var(--text-primary)]">{request?.message}</p>
            </AppModal>
        </ConfirmContext.Provider>
    );
}

export function useConfirm(): ConfirmFn {
    const fn = useContext(ConfirmContext);
    if (!fn) {
        throw new Error('useConfirm must be used within ConfirmProvider');
    }
    return fn;
}
