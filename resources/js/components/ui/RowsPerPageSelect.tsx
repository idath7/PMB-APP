import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { CustomSelect } from './CustomSelect';
import { NumericInput } from './NumericInput';

export const PRESET_PAGE_SIZES = [10, 25, 50, 100] as const;
export const MIN_CUSTOM_PAGE_SIZE = 1;
export const MAX_CUSTOM_PAGE_SIZE = 500;

interface RowsPerPageSelectProps {
    value: number;
    onChange: (nextSize: number) => void;
    disabled?: boolean;
    label?: string;
    className?: string;
}

/**
 * Reusable rows-per-page selector using CustomSelect + NumericInput.
 * Selecting "Kustom..." reveals a digits-only input (1–500) that applies automatically
 * after a 450ms debounce or immediately on Enter (no manual Apply button required).
 */
export function RowsPerPageSelect({
    value,
    onChange,
    disabled = false,
    label = 'Tampil',
    className = '',
}: RowsPerPageSelectProps) {
    const isPreset = (PRESET_PAGE_SIZES as readonly number[]).includes(value);
    const [customMode, setCustomMode] = useState(!isPreset);
    const [customDraft, setCustomDraft] = useState(String(value));
    const [rangeError, setRangeError] = useState<string | null>(null);
    const debounceRef = useRef<number | null>(null);
    const inputRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const matchesPreset = (PRESET_PAGE_SIZES as readonly number[]).includes(value);
        if (!matchesPreset) {
            setCustomMode(true);
            setCustomDraft(String(value));
            setRangeError(null);
        } else if (!customMode) {
            setCustomDraft(String(value));
            setRangeError(null);
        }
    }, [value, customMode]);

    useEffect(() => {
        return () => {
            if (debounceRef.current) {
                window.clearTimeout(debounceRef.current);
            }
        };
    }, []);

    function commitCustom(rawDigits: string) {
        if (!rawDigits.trim()) {
            setRangeError(`Isi ${MIN_CUSTOM_PAGE_SIZE}–${MAX_CUSTOM_PAGE_SIZE}`);
            return;
        }
        const parsed = Number.parseInt(rawDigits, 10);
        if (Number.isNaN(parsed) || parsed < MIN_CUSTOM_PAGE_SIZE || parsed > MAX_CUSTOM_PAGE_SIZE) {
            setRangeError(`Rentang ${MIN_CUSTOM_PAGE_SIZE}–${MAX_CUSTOM_PAGE_SIZE}`);
            return;
        }
        setRangeError(null);
        if (parsed !== value) {
            onChange(parsed);
        }
    }

    function handleSelectChange(next: string) {
        if (debounceRef.current) {
            window.clearTimeout(debounceRef.current);
            debounceRef.current = null;
        }

        if (next === 'custom') {
            setCustomMode(true);
            setCustomDraft(String(value));
            setRangeError(null);
            window.setTimeout(() => {
                inputRef.current?.querySelector('input')?.focus();
                inputRef.current?.querySelector('input')?.select();
            }, 20);
            return;
        }

        const parsed = Number.parseInt(next, 10);
        if (!Number.isNaN(parsed)) {
            setCustomMode(false);
            setRangeError(null);
            if (parsed !== value) {
                onChange(parsed);
            }
        }
    }

    function handleCustomChange(digits: string) {
        setCustomDraft(digits);
        if (debounceRef.current) {
            window.clearTimeout(debounceRef.current);
        }
        if (!digits.trim()) {
            setRangeError(`Isi ${MIN_CUSTOM_PAGE_SIZE}–${MAX_CUSTOM_PAGE_SIZE}`);
            return;
        }
        const parsed = Number.parseInt(digits, 10);
        if (Number.isNaN(parsed) || parsed < MIN_CUSTOM_PAGE_SIZE || parsed > MAX_CUSTOM_PAGE_SIZE) {
            setRangeError(`Rentang ${MIN_CUSTOM_PAGE_SIZE}–${MAX_CUSTOM_PAGE_SIZE}`);
            return;
        }
        setRangeError(null);
        debounceRef.current = window.setTimeout(() => {
            if (parsed !== value) {
                onChange(parsed);
            }
        }, 450);
    }

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key === 'Enter') {
            event.preventDefault();
            if (debounceRef.current) {
                window.clearTimeout(debounceRef.current);
                debounceRef.current = null;
            }
            commitCustom(customDraft);
        }
    }

    return (
        <div className={`flex flex-wrap items-center gap-2 text-[12px] text-[var(--text-muted)] ${className}`}>
            <span className="shrink-0 font-medium">{label}</span>
            <CustomSelect
                size="sm"
                searchable={false}
                disabled={disabled}
                ariaLabel="Jumlah baris per halaman"
                value={customMode ? 'custom' : String(value)}
                onChange={handleSelectChange}
                options={[
                    ...PRESET_PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} baris` })),
                    { value: 'custom', label: 'Kustom...' },
                ]}
                className="w-[116px] shrink-0"
            />
            {customMode && (
                <div ref={inputRef} onKeyDown={handleKeyDown} className="flex items-center gap-1.5">
                    <NumericInput
                        value={customDraft}
                        onChange={handleCustomChange}
                        maxLength={3}
                        disabled={disabled}
                        ariaLabel="Jumlah baris kustom"
                        placeholder="1-500"
                        className={`min-h-[36px] w-[72px] rounded-[2px] border bg-[var(--surface-input)] px-2.5 py-1 text-center font-mono text-[12px] font-semibold text-[var(--text-primary)] outline-none focus:border-[#01a9ac] ${
                            rangeError ? 'border-[#fe5d70]' : 'border-[var(--border-input)]'
                        }`}
                    />
                    <span className="hidden text-[11px] sm:inline">baris</span>
                    {rangeError && <span className="text-[11px] font-medium text-[#fe5d70]">{rangeError}</span>}
                </div>
            )}
        </div>
    );
}
