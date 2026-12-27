import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

export interface SelectOption {
    value: string;
    label: string;
    description?: string;
    disabled?: boolean;
}

interface CustomSelectProps {
    id?: string;
    value: string;
    onChange: (value: string) => void;
    options: SelectOption[];
    placeholder?: string;
    disabled?: boolean;
    searchable?: boolean;
    className?: string;
    size?: 'sm' | 'md';
    ariaLabel?: string;
}

interface MenuCoords {
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
}

export function CustomSelect({
    id,
    value,
    onChange,
    options,
    placeholder = 'Pilih opsi...',
    disabled = false,
    searchable,
    className = '',
    size = 'md',
    ariaLabel,
}: CustomSelectProps) {
    const autoId = useId();
    const triggerId = id ?? autoId;
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [activeIndex, setActiveIndex] = useState(-1);
    const [coords, setCoords] = useState<MenuCoords | null>(null);
    const { mounted: menuMounted, isVisible: menuVisible } = useAnimatedPresence(open, 150);

    const showSearch = searchable ?? options.length > 6;

    const selectedOption = useMemo(() => options.find((opt) => opt.value === value) ?? null, [options, value]);

    const filteredOptions = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return options;
        return options.filter(
            (opt) =>
                opt.label.toLowerCase().includes(q) || (opt.description && opt.description.toLowerCase().includes(q)),
        );
    }, [options, search]);

    const updatePosition = () => {
        const el = triggerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const estimatedHeight = Math.min(280, filteredOptions.length * 42 + (showSearch ? 50 : 12));
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

        const maxMenuWidth = Math.min(window.innerWidth - 16, Math.max(rect.width, 180));
        const clampedLeft = Math.max(8, Math.min(rect.left, window.innerWidth - maxMenuWidth - 8));

        setCoords({
            top: openUpward ? Math.max(8, rect.top - 4) : rect.bottom + 4,
            left: clampedLeft,
            width: maxMenuWidth,
            openUpward,
        });
    };

    useLayoutEffect(() => {
        if (!open) return;
        updatePosition();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, filteredOptions.length]);

    useEffect(() => {
        if (!open) {
            setSearch('');
            return;
        }

        const currentIdx = filteredOptions.findIndex((o) => o.value === value && !o.disabled);
        setActiveIndex(currentIdx >= 0 ? currentIdx : 0);

        if (showSearch) {
            window.setTimeout(() => searchInputRef.current?.focus(), 10);
        }

        function handleClickOutside(event: MouseEvent) {
            const target = event.target as Node;
            if (
                triggerRef.current &&
                !triggerRef.current.contains(target) &&
                menuRef.current &&
                !menuRef.current.contains(target)
            ) {
                setOpen(false);
            }
        }

        function handleScrollOrResize() {
            updatePosition();
        }

        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('resize', handleScrollOrResize);
        window.addEventListener('scroll', handleScrollOrResize, true);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('resize', handleScrollOrResize);
            window.removeEventListener('scroll', handleScrollOrResize, true);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    function handleSelect(option: SelectOption) {
        if (option.disabled) return;
        onChange(option.value);
        setOpen(false);
        triggerRef.current?.focus();
    }

    function handleKeyDown(event: KeyboardEvent) {
        if (disabled) return;
        if (!open) {
            if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
                event.preventDefault();
                setOpen(true);
            }
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            triggerRef.current?.focus();
        } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActiveIndex((prev) => {
                if (filteredOptions.length === 0) return -1;
                return (prev + 1) % filteredOptions.length;
            });
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((prev) => {
                if (filteredOptions.length === 0) return -1;
                return prev <= 0 ? filteredOptions.length - 1 : prev - 1;
            });
        } else if (event.key === 'Enter') {
            event.preventDefault();
            const picked = filteredOptions[activeIndex];
            if (picked && !picked.disabled) {
                handleSelect(picked);
            }
        }
    }

    const sizeClass = size === 'sm' ? 'min-h-[36px] px-2.5 py-1.5 text-[12px]' : 'min-h-[40px] px-3 py-2 text-[13px]';

    return (
        <div className={`relative ${className}`}>
            <button
                ref={triggerRef}
                id={triggerId}
                type="button"
                role="combobox"
                aria-expanded={open}
                aria-haspopup="listbox"
                aria-label={ariaLabel}
                disabled={disabled}
                onClick={() => !disabled && setOpen((prev) => !prev)}
                onKeyDown={handleKeyDown}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] text-left text-[var(--text-primary)] transition-colors outline-none hover:border-[#01a9ac]/70 focus:border-[#01a9ac] disabled:cursor-not-allowed disabled:opacity-60 ${sizeClass}`}
            >
                <span className={`truncate ${selectedOption ? '' : 'text-[var(--text-muted)]'}`}>
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
                        open ? 'rotate-180 text-[#01a9ac]' : ''
                    }`}
                />
            </button>

            {menuMounted &&
                coords &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        ref={menuRef}
                        role="listbox"
                        data-spmb-popover="open"
                        onKeyDown={handleKeyDown}
                        style={{
                            position: 'fixed',
                            left: `${coords.left}px`,
                            width: `${coords.width}px`,
                            top: coords.openUpward ? undefined : `${coords.top}px`,
                            bottom: coords.openUpward ? `${window.innerHeight - coords.top}px` : undefined,
                            boxShadow: 'var(--shadow-dropdown)',
                            transformOrigin: coords.openUpward ? 'bottom center' : 'top center',
                        }}
                        className={`z-[70] overflow-hidden rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-dropdown)] text-[var(--text-primary)] transition-all duration-150 ease-out ${
                            menuVisible
                                ? 'translate-y-0 scale-100 opacity-100'
                                : coords.openUpward
                                  ? 'translate-y-1.5 scale-[0.97] opacity-0'
                                  : '-translate-y-1.5 scale-[0.97] opacity-0'
                        }`}
                    >
                        {showSearch && (
                            <div className="border-b border-[var(--border-default)] p-2">
                                <div className="relative">
                                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                                    <input
                                        ref={searchInputRef}
                                        type="text"
                                        value={search}
                                        onChange={(e) => {
                                            setSearch(e.target.value);
                                            setActiveIndex(0);
                                        }}
                                        placeholder="Cari pilihan..."
                                        className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-1.5 pr-2.5 pl-8 text-[12px] text-[var(--text-primary)] outline-none focus:border-[#01a9ac]"
                                    />
                                </div>
                            </div>
                        )}

                        <div className="max-h-[240px] overflow-y-auto py-1">
                            {filteredOptions.length === 0 ? (
                                <div className="px-3 py-3 text-center text-[12px] text-[var(--text-muted)]">
                                    Tidak ada pilihan yang cocok
                                </div>
                            ) : (
                                filteredOptions.map((opt, idx) => {
                                    const isSelected = opt.value === value;
                                    const isActive = idx === activeIndex;
                                    return (
                                        <button
                                            key={`${opt.value}-${idx}`}
                                            type="button"
                                            role="option"
                                            aria-selected={isSelected}
                                            disabled={opt.disabled}
                                            onMouseEnter={() => setActiveIndex(idx)}
                                            onClick={() => handleSelect(opt)}
                                            className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                                                isSelected
                                                    ? 'bg-[#01a9ac]/12 font-semibold text-[#01a9ac]'
                                                    : isActive
                                                      ? 'bg-black/[0.04] dark:bg-white/[0.06]'
                                                      : ''
                                            }`}
                                        >
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate">{opt.label}</span>
                                                {opt.description && (
                                                    <span className="block truncate text-[11px] font-normal text-[var(--text-muted)]">
                                                        {opt.description}
                                                    </span>
                                                )}
                                            </span>
                                            {isSelected && <Check className="h-4 w-4 shrink-0 text-[#01a9ac]" />}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>,
                    document.body,
                )}
        </div>
    );
}
