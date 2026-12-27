import { Check, Minus } from 'lucide-react';

export interface CustomCheckboxProps {
    checked: boolean;
    indeterminate?: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    variant?: 'primary' | 'danger' | 'success';
    ariaLabel: string;
    className?: string;
}

const VARIANT_CLASSES: Record<NonNullable<CustomCheckboxProps['variant']>, string> = {
    primary: 'border-[#01a9ac] bg-[#01a9ac] text-white focus-visible:ring-[#01a9ac]/30',
    danger: 'border-[#fe5d70] bg-[#fe5d70] text-white focus-visible:ring-[#fe5d70]/30',
    success: 'border-[#0ac282] bg-[#0ac282] text-white focus-visible:ring-[#0ac282]/30',
};

const HOVER_BORDER_CLASSES: Record<NonNullable<CustomCheckboxProps['variant']>, string> = {
    primary: 'hover:border-[#01a9ac] focus-visible:ring-[#01a9ac]/25',
    danger: 'hover:border-[#fe5d70] focus-visible:ring-[#fe5d70]/25',
    success: 'hover:border-[#0ac282] focus-visible:ring-[#0ac282]/25',
};

/**
 * Custom Adminty v3.6.0 checkbox for table multi-select / group selection.
 * Uses `role="checkbox"` with Lucide icons for crisp Light/Dark parity without browser-native styling.
 */
export function CustomCheckbox({
    checked,
    indeterminate = false,
    onChange,
    disabled = false,
    variant = 'primary',
    ariaLabel,
    className = '',
}: CustomCheckboxProps) {
    const isActive = checked || indeterminate;

    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={indeterminate ? 'mixed' : checked}
            aria-label={ariaLabel}
            disabled={disabled}
            onClick={() => {
                if (!disabled) {
                    onChange(!checked);
                }
            }}
            className={`inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[3px] transition-colors outline-none hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/[0.06] ${className}`}
        >
            <span
                className={`flex h-[16px] w-[16px] items-center justify-center rounded-[2px] border-[1.5px] transition-colors focus-visible:ring-2 ${
                    isActive
                        ? VARIANT_CLASSES[variant]
                        : `border-[#b5bec8] bg-[var(--surface-input)] dark:border-[#64748b] ${HOVER_BORDER_CLASSES[variant]}`
                }`}
            >
                {indeterminate ? (
                    <Minus className="h-3 w-3" strokeWidth={3} />
                ) : checked ? (
                    <Check className="h-3 w-3" strokeWidth={3} />
                ) : null}
            </span>
        </button>
    );
}
