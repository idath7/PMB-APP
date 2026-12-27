import type { ClipboardEvent, KeyboardEvent } from 'react';
import { onlyDigits, shouldBlockNonDigitKey } from '../../lib/numericInput';

interface NumericInputProps {
    id?: string;
    name?: string;
    value: string;
    onChange: (digits: string) => void;
    maxLength?: number;
    exactLength?: number;
    showCounter?: boolean;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    autoFocus?: boolean;
    autoComplete?: string;
    className?: string;
    ariaLabel?: string;
}

/**
 * Strict digits-only input for NIK (16), NISN (10), NPSN (8), WhatsApp/Phone (9–15),
 * OTP codes (6), and Graduation Year (4). Blocks letters, spaces, and symbols on
 * both keystrokes and paste while opening the numeric keypad on mobile phones.
 */
export function NumericInput({
    id,
    name,
    value,
    onChange,
    maxLength,
    exactLength,
    showCounter = false,
    placeholder,
    disabled = false,
    required = false,
    autoFocus = false,
    autoComplete,
    className = '',
    ariaLabel,
}: NumericInputProps) {
    const effectiveMax = maxLength ?? exactLength;
    const cleanValue = onlyDigits(value, effectiveMax);

    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (shouldBlockNonDigitKey(event)) {
            event.preventDefault();
        }
    }

    function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
        event.preventDefault();
        const pasted = event.clipboardData.getData('text') ?? '';
        const sanitized = onlyDigits(pasted, effectiveMax);
        const input = event.currentTarget;
        const start = input.selectionStart ?? cleanValue.length;
        const end = input.selectionEnd ?? cleanValue.length;
        const merged = onlyDigits(cleanValue.slice(0, start) + sanitized + cleanValue.slice(end), effectiveMax);
        onChange(merged);
    }

    const isExactMatch = typeof exactLength === 'number' && cleanValue.length === exactLength;

    return (
        <div className="relative">
            <input
                id={id}
                name={name}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoFocus={autoFocus}
                autoComplete={autoComplete}
                disabled={disabled}
                required={required}
                aria-label={ariaLabel}
                maxLength={effectiveMax}
                placeholder={placeholder}
                value={cleanValue}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                onChange={(e) => onChange(onlyDigits(e.target.value, effectiveMax))}
                className={`${className} ${showCounter && effectiveMax ? 'pr-14' : ''}`}
            />
            {showCounter && effectiveMax && (
                <span
                    className={`pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${
                        isExactMatch
                            ? 'bg-[#0ac282]/15 text-[#0ac282]'
                            : 'bg-[var(--surface-canvas)] text-[var(--text-muted)]'
                    }`}
                >
                    {cleanValue.length}/{effectiveMax}
                </span>
            )}
        </div>
    );
}
