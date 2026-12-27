import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import {
    MONTHS_EN,
    MONTHS_ID,
    WEEKDAYS_SHORT_EN,
    WEEKDAYS_SHORT_ID,
    parseIsoDateParts,
    useDateFormat,
} from '../../lib/datetime';

interface DateInputProps {
    id?: string;
    value: string;
    onChange: (isoDate: string) => void;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    clearable?: boolean;
    invalid?: boolean;
    className?: string;
    ariaLabel?: string;
}

interface PopoverCoords {
    top: number;
    left: number;
    openUpward: boolean;
}

type CalendarView = 'days' | 'months' | 'years';

function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

function toIso(year: number, month: number, day: number): string {
    return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Interactive regional date picker:
 * - Immediately opens calendar popover when the field is clicked or focused (no need to click tiny icon).
 * - Prevents typing errors (read-only formatted display + direct month & year quick pickers).
 */
export function DateInput({
    id,
    value,
    onChange,
    placeholder,
    disabled = false,
    required = false,
    clearable = true,
    invalid = false,
    className = '',
    ariaLabel,
}: DateInputProps) {
    const autoId = useId();
    const inputId = id ?? autoId;
    const { config, isIndonesian, formatDate } = useDateFormat();
    const months = isIndonesian ? MONTHS_ID : MONTHS_EN;
    const weekdays = isIndonesian ? WEEKDAYS_SHORT_ID : WEEKDAYS_SHORT_EN;

    const anchorRef = useRef<HTMLDivElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);

    const parsed = useMemo(() => parseIsoDateParts(value), [value]);
    const today = useMemo(() => {
        const d = new Date();
        return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
    }, []);

    const [open, setOpen] = useState(false);
    const [view, setView] = useState<CalendarView>('days');
    const [viewYear, setViewYear] = useState(parsed?.year ?? today.year);
    const [viewMonth, setViewMonth] = useState(parsed?.month ?? today.month);
    const [coords, setCoords] = useState<PopoverCoords | null>(null);

    const { mounted, isVisible } = useAnimatedPresence(open, 150);

    const displayText = useMemo(() => (value ? formatDate(value, '') : ''), [value, formatDate]);

    useEffect(() => {
        if (parsed) {
            setViewYear(parsed.year);
            setViewMonth(parsed.month);
        }
    }, [parsed]);

    const updatePosition = () => {
        const el = anchorRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const popW = Math.min(316, window.innerWidth - 16);
        const popH = 345;
        const spaceBelow = window.innerHeight - rect.bottom;
        const openUpward = spaceBelow < popH && rect.top > spaceBelow;
        const left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
        setCoords({
            top: openUpward ? Math.max(8, rect.top - 4) : rect.bottom + 4,
            left,
            openUpward,
        });
    };

    useLayoutEffect(() => {
        if (!open) return;
        updatePosition();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => {
        if (!open) {
            setView('days');
            return;
        }
        function onMouseDown(event: MouseEvent) {
            const target = event.target as Node;
            if (
                anchorRef.current &&
                !anchorRef.current.contains(target) &&
                popoverRef.current &&
                !popoverRef.current.contains(target)
            ) {
                setOpen(false);
            }
        }
        function onKey(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        }
        document.addEventListener('mousedown', onMouseDown);
        window.addEventListener('keydown', onKey);
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        return () => {
            document.removeEventListener('mousedown', onMouseDown);
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const daysInGrid = useMemo(() => {
        const firstDayWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
        const totalDays = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
        const cells: Array<{ day: number | null; iso: string | null }> = [];
        for (let i = 0; i < firstDayWeekday; i++) {
            cells.push({ day: null, iso: null });
        }
        for (let d = 1; d <= totalDays; d++) {
            cells.push({ day: d, iso: toIso(viewYear, viewMonth, d) });
        }
        return cells;
    }, [viewYear, viewMonth]);

    const yearBlockStart = Math.floor(viewYear / 12) * 12;
    const yearOptions = useMemo(() => Array.from({ length: 12 }, (_, idx) => yearBlockStart + idx), [yearBlockStart]);

    function prevMonth() {
        if (viewMonth === 1) {
            setViewMonth(12);
            setViewYear((y) => y - 1);
        } else {
            setViewMonth((m) => m - 1);
        }
    }

    function nextMonth() {
        if (viewMonth === 12) {
            setViewMonth(1);
            setViewYear((y) => y + 1);
        } else {
            setViewMonth((m) => m + 1);
        }
    }

    const resolvedPlaceholder =
        placeholder ??
        (isIndonesian
            ? `Pilih tanggal (${config.dateFormat === 'yyyy-MM-dd' ? 'tttt-bb-hh' : 'hh/bb/tttt'})`
            : 'Select date');

    return (
        <div ref={anchorRef} className={`relative ${className}`}>
            <div className="flex items-center">
                <input
                    id={inputId}
                    type="text"
                    readOnly
                    disabled={disabled}
                    required={required}
                    aria-label={ariaLabel}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    placeholder={resolvedPlaceholder}
                    value={displayText}
                    onClick={() => {
                        if (!disabled) setOpen(true);
                    }}
                    onFocus={() => {
                        if (!disabled) setOpen(true);
                    }}
                    onKeyDown={(e) => {
                        if (disabled) return;
                        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
                            e.preventDefault();
                            setOpen(true);
                        } else if ((e.key === 'Backspace' || e.key === 'Delete') && clearable && !required) {
                            e.preventDefault();
                            onChange('');
                        }
                    }}
                    className={`min-h-[40px] w-full cursor-pointer rounded-[2px] border bg-[var(--surface-input)] py-2 pr-16 pl-3 text-[13px] text-[var(--text-primary)] transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                        invalid
                            ? 'border-[#fe5d70] focus:border-[#fe5d70] focus:ring-2 focus:ring-[#fe5d70]/15'
                            : open
                              ? 'border-[#01a9ac] ring-2 ring-[#01a9ac]/15'
                              : 'border-[var(--border-input)] hover:border-[#01a9ac]/70'
                    }`}
                />
                <div className="absolute right-1.5 flex items-center gap-0.5">
                    {clearable && !required && value && !disabled && (
                        <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                                e.stopPropagation();
                                onChange('');
                            }}
                            aria-label="Hapus tanggal"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] hover:bg-black/5 hover:text-[#fe5d70] dark:hover:bg-white/10"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                    <button
                        type="button"
                        tabIndex={-1}
                        disabled={disabled}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => !disabled && setOpen((prev) => !prev)}
                        aria-label="Buka kalender"
                        className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors disabled:opacity-50 ${
                            open
                                ? 'bg-[#01a9ac]/15 text-[#01a9ac]'
                                : 'text-[var(--text-muted)] hover:bg-[#01a9ac]/10 hover:text-[#01a9ac]'
                        }`}
                    >
                        <Calendar className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {mounted &&
                coords &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        ref={popoverRef}
                        role="dialog"
                        data-spmb-popover="open"
                        aria-label={isIndonesian ? 'Pemilih Tanggal' : 'Date Picker'}
                        style={{
                            position: 'fixed',
                            left: `${coords.left}px`,
                            width: `${Math.min(316, window.innerWidth - 16)}px`,
                            top: coords.openUpward ? undefined : `${coords.top}px`,
                            bottom: coords.openUpward ? `${window.innerHeight - coords.top}px` : undefined,
                            boxShadow: 'var(--shadow-dropdown)',
                            transformOrigin: coords.openUpward ? 'bottom center' : 'top center',
                        }}
                        className={`z-[75] overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-dropdown)] p-3 text-[var(--text-primary)] transition-all duration-150 ease-out ${
                            isVisible
                                ? 'translate-y-0 scale-100 opacity-100'
                                : coords.openUpward
                                  ? 'translate-y-1.5 scale-[0.97] opacity-0'
                                  : '-translate-y-1.5 scale-[0.97] opacity-0'
                        }`}
                    >
                        {/* Calendar Header with direct Month & Year buttons */}
                        <div className="mb-2.5 flex items-center justify-between gap-1">
                            <button
                                type="button"
                                onClick={() => {
                                    if (view === 'years') setViewYear((y) => y - 12);
                                    else if (view === 'months') setViewYear((y) => y - 1);
                                    else prevMonth();
                                }}
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] hover:bg-black/5 dark:hover:bg-white/10"
                                aria-label="Sebelumnya"
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </button>

                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => setView((v) => (v === 'months' ? 'days' : 'months'))}
                                    className={`inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2 py-1 text-[13px] font-bold transition-colors ${
                                        view === 'months'
                                            ? 'bg-[#01a9ac] text-white'
                                            : 'text-[var(--text-heading)] hover:bg-[#01a9ac]/12 hover:text-[#01a9ac]'
                                    }`}
                                >
                                    <span>{months[viewMonth - 1]}</span>
                                    <ChevronDown className="h-3 w-3 opacity-75" />
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setView((v) => (v === 'years' ? 'days' : 'years'))}
                                    className={`inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2 py-1 text-[13px] font-bold transition-colors ${
                                        view === 'years'
                                            ? 'bg-[#01a9ac] text-white'
                                            : 'text-[var(--text-heading)] hover:bg-[#01a9ac]/12 hover:text-[#01a9ac]'
                                    }`}
                                >
                                    <span>
                                        {view === 'years' ? `${yearBlockStart}–${yearBlockStart + 11}` : viewYear}
                                    </span>
                                    <ChevronDown className="h-3 w-3 opacity-75" />
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    if (view === 'years') setViewYear((y) => y + 12);
                                    else if (view === 'months') setViewYear((y) => y + 1);
                                    else nextMonth();
                                }}
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] hover:bg-black/5 dark:hover:bg-white/10"
                                aria-label="Berikutnya"
                            >
                                <ChevronRight className="h-4 w-4" />
                            </button>
                        </div>

                        {view === 'months' ? (
                            <div className="grid grid-cols-3 gap-1.5 py-1">
                                {months.map((label, idx) => {
                                    const m = idx + 1;
                                    return (
                                        <button
                                            key={label}
                                            type="button"
                                            onClick={() => {
                                                setViewMonth(m);
                                                setView('days');
                                            }}
                                            className={`min-h-[38px] cursor-pointer rounded-[5px] px-1 text-[12.5px] font-semibold transition-colors ${
                                                m === viewMonth
                                                    ? 'bg-[#01a9ac] text-white'
                                                    : 'hover:bg-[#01a9ac]/12 hover:text-[#01a9ac]'
                                            }`}
                                        >
                                            {label.slice(0, 3)}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : view === 'years' ? (
                            <div className="grid grid-cols-3 gap-1.5 py-1">
                                {yearOptions.map((yr) => (
                                    <button
                                        key={yr}
                                        type="button"
                                        onClick={() => {
                                            setViewYear(yr);
                                            setView('months');
                                        }}
                                        className={`min-h-[38px] cursor-pointer rounded-[5px] text-[12.5px] font-semibold transition-colors ${
                                            yr === viewYear
                                                ? 'bg-[#01a9ac] text-white'
                                                : 'hover:bg-[#01a9ac]/12 hover:text-[#01a9ac]'
                                        }`}
                                    >
                                        {yr}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <>
                                <div className="mb-1 grid grid-cols-7 gap-0.5 text-center">
                                    {weekdays.map((wd) => (
                                        <div
                                            key={wd}
                                            className="py-1 text-[11px] font-bold text-[var(--text-muted)] uppercase"
                                        >
                                            {wd}
                                        </div>
                                    ))}
                                </div>
                                <div className="grid grid-cols-7 gap-0.5">
                                    {daysInGrid.map((cell, idx) => {
                                        if (!cell.day || !cell.iso) {
                                            return <span key={`empty-${idx}`} />;
                                        }
                                        const isSelected = cell.iso === value;
                                        const isToday =
                                            viewYear === today.year &&
                                            viewMonth === today.month &&
                                            cell.day === today.day;
                                        return (
                                            <button
                                                key={cell.iso}
                                                type="button"
                                                onClick={() => {
                                                    onChange(cell.iso!);
                                                    setOpen(false);
                                                }}
                                                className={`flex h-9 w-full cursor-pointer items-center justify-center rounded-[5px] text-[12.5px] transition-colors ${
                                                    isSelected
                                                        ? 'bg-[#01a9ac] font-bold text-white shadow-sm'
                                                        : isToday
                                                          ? 'border border-[#01a9ac] font-bold text-[#01a9ac] hover:bg-[#01a9ac]/12'
                                                          : 'hover:bg-[#01a9ac]/12 hover:text-[#01a9ac]'
                                                }`}
                                            >
                                                {cell.day}
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        )}

                        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-default)] pt-2">
                            <button
                                type="button"
                                onClick={() => {
                                    const iso = toIso(today.year, today.month, today.day);
                                    onChange(iso);
                                    setOpen(false);
                                }}
                                className="cursor-pointer rounded-[4px] px-2.5 py-1 text-[11.5px] font-semibold text-[#01a9ac] hover:bg-[#01a9ac]/10"
                            >
                                {isIndonesian ? 'Hari Ini' : 'Today'}
                            </button>
                            {clearable && !required && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onChange('');
                                        setOpen(false);
                                    }}
                                    className="cursor-pointer rounded-[4px] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-muted)] hover:text-[#fe5d70]"
                                >
                                    {isIndonesian ? 'Kosongkan' : 'Clear'}
                                </button>
                            )}
                        </div>
                    </div>,
                    document.body,
                )}
        </div>
    );
}
