import { usePage } from '@inertiajs/react';
import { useMemo } from 'react';
import type { SharedProps } from '../types/spmb';

export interface RegionalFormatConfig {
    locale: string;
    timezone: string;
    dateFormat: string;
    use24HourClock: boolean;
}

export const MONTHS_ID = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
] as const;

export const MONTHS_EN = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
] as const;

export const WEEKDAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;
export const WEEKDAYS_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
export const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export const WEEKDAYS_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const TIMEZONE_OPTIONS = [
    { value: 'Asia/Jakarta', label: 'WIB — Waktu Indonesia Barat (Asia/Jakarta, UTC+7)' },
    { value: 'Asia/Makassar', label: 'WITA — Waktu Indonesia Tengah (Asia/Makassar, UTC+8)' },
    { value: 'Asia/Jayapura', label: 'WIT — Waktu Indonesia Timur (Asia/Jayapura, UTC+9)' },
    { value: 'UTC', label: 'UTC — Waktu Universal Terkoordinasi (UTC+0)' },
];

export const LOCALE_OPTIONS = [
    { value: 'id-ID', label: 'Indonesia (dd/mm/yyyy · Bahasa Indonesia)' },
    { value: 'en-GB', label: 'Internasional (dd/mm/yyyy · English)' },
    { value: 'en-US', label: 'Amerika Serikat (mm/dd/yyyy · English)' },
];

export const DATE_FORMAT_OPTIONS = [
    { value: 'dd/MM/yyyy', label: 'dd/mm/yyyy (Contoh: 25/12/2026)' },
    { value: 'dd-MM-yyyy', label: 'dd-mm-yyyy (Contoh: 25-12-2026)' },
    { value: 'yyyy-MM-dd', label: 'yyyy-mm-dd (Contoh: 2026-12-25)' },
    { value: 'MM/dd/yyyy', label: 'mm/dd/yyyy (Contoh: 12/25/2026)' },
];

export const DEFAULT_REGIONAL_CONFIG: RegionalFormatConfig = {
    locale: 'id-ID',
    timezone: 'Asia/Jakarta',
    dateFormat: 'dd/MM/yyyy',
    use24HourClock: true,
};

export function timezoneAbbr(timezone: string): string {
    if (timezone === 'Asia/Jakarta') return 'WIB';
    if (timezone === 'Asia/Makassar') return 'WITA';
    if (timezone === 'Asia/Jayapura') return 'WIT';
    return 'UTC';
}

export function isIndonesianLocale(locale: string): boolean {
    return locale.toLowerCase().startsWith('id');
}

export function parseIsoDateParts(raw: string | null | undefined): { year: number; month: number; day: number } | null {
    if (!raw) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return { year, month, day };
}

function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

function formatNumericParts(year: number, month: number, day: number, dateFormat: string): string {
    const d = pad2(day);
    const m = pad2(month);
    const y = String(year).padStart(4, '0');
    switch (dateFormat) {
        case 'dd-MM-yyyy':
            return `${d}-${m}-${y}`;
        case 'yyyy-MM-dd':
            return `${y}-${m}-${d}`;
        case 'MM/dd/yyyy':
            return `${m}/${d}/${y}`;
        default:
            return `${d}/${m}/${y}`;
    }
}

function extractZonedParts(
    value: string | Date,
    timezone: string,
): { year: number; month: number; day: number; hour: number; minute: number; weekday: number } | null {
    const dateObj = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(dateObj.getTime())) return null;

    try {
        const dtf = new Intl.DateTimeFormat('en-GB', {
            timeZone: timezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            weekday: 'short',
            hour12: false,
        });
        const parts = dtf.formatToParts(dateObj);
        const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
        const weekdayText = get('weekday');
        const weekdayMap: Record<string, number> = {
            Sun: 0,
            Mon: 1,
            Tue: 2,
            Wed: 3,
            Thu: 4,
            Fri: 5,
            Sat: 6,
        };
        const rawHour = Number(get('hour'));
        return {
            year: Number(get('year')),
            month: Number(get('month')),
            day: Number(get('day')),
            hour: rawHour === 24 ? 0 : rawHour,
            minute: Number(get('minute')),
            weekday: weekdayMap[weekdayText] ?? dateObj.getUTCDay(),
        };
    } catch {
        return {
            year: dateObj.getFullYear(),
            month: dateObj.getMonth() + 1,
            day: dateObj.getDate(),
            hour: dateObj.getHours(),
            minute: dateObj.getMinutes(),
            weekday: dateObj.getDay(),
        };
    }
}

function formatClock(hour: number, minute: number, use24Hour: boolean): string {
    if (use24Hour) {
        return `${pad2(hour)}:${pad2(minute)}`;
    }
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${pad2(h12)}:${pad2(minute)} ${suffix}`;
}

export function formatDateValue(
    raw: string | null | undefined,
    cfg: RegionalFormatConfig = DEFAULT_REGIONAL_CONFIG,
    fallback = '—',
): string {
    if (!raw) return fallback;
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
    if (isDateOnly) {
        const parts = parseIsoDateParts(raw);
        if (!parts) return fallback;
        return formatNumericParts(parts.year, parts.month, parts.day, cfg.dateFormat);
    }
    const zoned = extractZonedParts(raw, cfg.timezone);
    if (!zoned) return raw;
    return formatNumericParts(zoned.year, zoned.month, zoned.day, cfg.dateFormat);
}

export function formatDateLongValue(
    raw: string | null | undefined,
    cfg: RegionalFormatConfig = DEFAULT_REGIONAL_CONFIG,
    fallback = '—',
): string {
    if (!raw) return fallback;
    const months = isIndonesianLocale(cfg.locale) ? MONTHS_ID : MONTHS_EN;
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
    if (isDateOnly) {
        const parts = parseIsoDateParts(raw);
        if (!parts) return fallback;
        const m = months[parts.month - 1] ?? '';
        return cfg.locale === 'en-US' ? `${m} ${parts.day}, ${parts.year}` : `${parts.day} ${m} ${parts.year}`;
    }
    const zoned = extractZonedParts(raw, cfg.timezone);
    if (!zoned) return raw;
    const m = months[zoned.month - 1] ?? '';
    return cfg.locale === 'en-US' ? `${m} ${zoned.day}, ${zoned.year}` : `${zoned.day} ${m} ${zoned.year}`;
}

export function formatDateFullValue(
    raw: string | null | undefined,
    cfg: RegionalFormatConfig = DEFAULT_REGIONAL_CONFIG,
    fallback = '—',
): string {
    if (!raw) return fallback;
    const isId = isIndonesianLocale(cfg.locale);
    const weekdays = isId ? WEEKDAYS_ID : WEEKDAYS_EN;
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
    if (isDateOnly) {
        const parts = parseIsoDateParts(raw);
        if (!parts) return fallback;
        const wd = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
        return `${weekdays[wd]}, ${formatDateLongValue(raw, cfg, fallback)}`;
    }
    const zoned = extractZonedParts(raw, cfg.timezone);
    if (!zoned) return raw;
    return `${weekdays[zoned.weekday]}, ${formatDateLongValue(raw, cfg, fallback)}`;
}

export function formatTimeValue(
    raw: string | null | undefined,
    cfg: RegionalFormatConfig = DEFAULT_REGIONAL_CONFIG,
    fallback = '—',
): string {
    if (!raw) return fallback;
    const zoned = extractZonedParts(raw, cfg.timezone);
    if (!zoned) return raw;
    return `${formatClock(zoned.hour, zoned.minute, cfg.use24HourClock)} ${timezoneAbbr(cfg.timezone)}`;
}

export function formatDateTimeValue(
    raw: string | null | undefined,
    cfg: RegionalFormatConfig = DEFAULT_REGIONAL_CONFIG,
    fallback = '—',
): string {
    if (!raw) return fallback;
    const zoned = extractZonedParts(raw, cfg.timezone);
    if (!zoned) return raw;
    const d = formatNumericParts(zoned.year, zoned.month, zoned.day, cfg.dateFormat);
    const t = formatClock(zoned.hour, zoned.minute, cfg.use24HourClock);
    return `${d} ${t} ${timezoneAbbr(cfg.timezone)}`;
}

export function formatDateTimeLongValue(
    raw: string | null | undefined,
    cfg: RegionalFormatConfig = DEFAULT_REGIONAL_CONFIG,
    fallback = '—',
): string {
    if (!raw) return fallback;
    const zoned = extractZonedParts(raw, cfg.timezone);
    if (!zoned) return raw;
    const d = formatDateLongValue(raw, cfg, fallback);
    const t = formatClock(zoned.hour, zoned.minute, cfg.use24HourClock);
    return `${d}, ${t} ${timezoneAbbr(cfg.timezone)}`;
}

export function useDateFormat() {
    const { school } = usePage<SharedProps>().props;
    const cfg: RegionalFormatConfig = useMemo(
        () => ({
            locale: school?.regional_locale || 'id-ID',
            timezone: school?.timezone || 'Asia/Jakarta',
            dateFormat: school?.date_format || 'dd/MM/yyyy',
            use24HourClock: school?.use_24_hour_clock ?? true,
        }),
        [school?.regional_locale, school?.timezone, school?.date_format, school?.use_24_hour_clock],
    );

    return useMemo(
        () => ({
            config: cfg,
            tzAbbr: timezoneAbbr(cfg.timezone),
            isIndonesian: isIndonesianLocale(cfg.locale),
            formatDate: (v: string | null | undefined, fallback = '—') => formatDateValue(v, cfg, fallback),
            formatDateLong: (v: string | null | undefined, fallback = '—') => formatDateLongValue(v, cfg, fallback),
            formatDateFull: (v: string | null | undefined, fallback = '—') => formatDateFullValue(v, cfg, fallback),
            formatTime: (v: string | null | undefined, fallback = '—') => formatTimeValue(v, cfg, fallback),
            formatDateTime: (v: string | null | undefined, fallback = '—') => formatDateTimeValue(v, cfg, fallback),
            formatDateTimeLong: (v: string | null | undefined, fallback = '—') =>
                formatDateTimeLongValue(v, cfg, fallback),
            formatDateRange: (
                start: string | null | undefined,
                end: string | null | undefined,
                longForm = false,
                fallback = 'Menyusul',
            ) => {
                if (!start) return fallback;
                const fn = longForm ? formatDateLongValue : formatDateValue;
                const s = fn(start, cfg, '');
                const e = end ? fn(end, cfg, '') : '';
                return e ? `${s} – ${e}` : s || fallback;
            },
        }),
        [cfg],
    );
}
