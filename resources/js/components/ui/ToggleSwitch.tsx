import { useId } from 'react';
import type { ReactNode } from 'react';

export type ToggleVariant = 'primary' | 'success' | 'danger';
export type ToggleSize = 'sm' | 'md';

export interface ToggleSwitchProps {
    id?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    variant?: ToggleVariant;
    size?: ToggleSize;
    ariaLabel?: string;
    /** Optional short text beside the switch (e.g. ['Ya', 'Tidak']) */
    stateText?: [string, string];
    className?: string;
}

const ACTIVE_TRACK_CLASSES: Record<ToggleVariant, string> = {
    primary: 'bg-[#01a9ac] border-[#01a9ac]',
    success: 'bg-[#0ac282] border-[#0ac282]',
    danger: 'bg-[#fe5d70] border-[#fe5d70]',
};

const ACTIVE_TEXT_CLASSES: Record<ToggleVariant, string> = {
    primary: 'text-[#01a9ac]',
    success: 'text-[#0ac282]',
    danger: 'text-[#fe5d70]',
};

const FOCUS_RING_CLASSES: Record<ToggleVariant, string> = {
    primary: 'focus-visible:ring-[#01a9ac]/45',
    success: 'focus-visible:ring-[#0ac282]/45',
    danger: 'focus-visible:ring-[#fe5d70]/45',
};

/**
 * Custom accessible On/Off Toggle Switch (100% pure Tailwind CSS v4, Light & Dark Mode).
 * Uses <button role="switch"> so it never triggers native browser checkbox chrome or double-firing inside <label>.
 */
export function ToggleSwitch({
    id,
    checked,
    onChange,
    disabled = false,
    variant = 'primary',
    size = 'md',
    ariaLabel,
    stateText,
    className = '',
}: ToggleSwitchProps) {
    const isSmall = size === 'sm';
    const trackSize = isSmall ? 'h-4 w-7' : 'h-[18px] w-8';
    const thumbSize = isSmall ? 'h-2.5 w-2.5' : 'h-3 w-3';
    const thumbShift = checked ? (isSmall ? 'translate-x-[14px]' : 'translate-x-[16px]') : 'translate-x-[2px]';

    const switchBtn = (
        <button
            id={id}
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={ariaLabel}
            disabled={disabled}
            onClick={() => {
                if (!disabled) onChange(!checked);
            }}
            className={`relative inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 ease-out outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-card)] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none ${trackSize} ${
                checked
                    ? ACTIVE_TRACK_CLASSES[variant]
                    : 'border-[#cbd5e1] bg-[#e2e8f0] dark:border-[#4b5c78] dark:bg-[#3a4861]'
            } ${FOCUS_RING_CLASSES[variant]} ${className}`}
        >
            <span
                aria-hidden="true"
                className={`pointer-events-none inline-block rounded-full bg-white shadow-xs transition-transform duration-200 ease-out motion-reduce:transition-none ${thumbSize} ${thumbShift}`}
            />
        </button>
    );

    if (!stateText) {
        return switchBtn;
    }

    return (
        <span className="inline-flex shrink-0 items-center gap-2">
            {switchBtn}
            <span
                className={`text-[11.5px] font-bold transition-colors select-none ${
                    checked ? ACTIVE_TEXT_CLASSES[variant] : 'text-[var(--text-muted)]'
                }`}
            >
                {checked ? stateText[0] : stateText[1]}
            </span>
        </span>
    );
}

export interface ToggleRowProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: ReactNode;
    description?: ReactNode;
    disabled?: boolean;
    variant?: ToggleVariant;
    size?: ToggleSize;
    stateText?: [string, string];
    className?: string;
    labelClassName?: string;
}

/**
 * Full-row tappable toggle control (ideal for mobile 360px+ touch targets and settings cards).
 */
export function ToggleRow({
    checked,
    onChange,
    label,
    description,
    disabled = false,
    variant = 'primary',
    size = 'md',
    stateText,
    className = '',
    labelClassName = '',
}: ToggleRowProps) {
    const autoId = useId();
    return (
        <div
            onClick={(e) => {
                if (disabled) return;
                const target = e.target as HTMLElement;
                if (target.closest('button[role="switch"]') || target.closest('label') || target.closest('a')) return;
                onChange(!checked);
            }}
            className={`flex items-center justify-between gap-3 ${
                disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
            } ${className}`}
        >
            <label
                htmlFor={autoId}
                className={`min-w-0 flex-1 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'} ${labelClassName}`}
            >
                {description ? (
                    <>
                        <div className="text-[13px] font-semibold text-[var(--text-heading)]">{label}</div>
                        <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">{description}</div>
                    </>
                ) : (
                    label
                )}
            </label>
            <ToggleSwitch
                id={autoId}
                checked={checked}
                onChange={onChange}
                disabled={disabled}
                variant={variant}
                size={size}
                stateText={stateText}
            />
        </div>
    );
}
