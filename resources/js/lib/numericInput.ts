/**
 * Strips every non-digit character (letters, spaces, punctuation) and caps length.
 */
export function onlyDigits(raw: string, maxLength?: number): string {
    const cleaned = raw.replace(/\D/g, '');
    return typeof maxLength === 'number' && maxLength > 0 ? cleaned.slice(0, maxLength) : cleaned;
}

/**
 * Keyboard guard for numeric-only fields: permits navigation & clipboard shortcuts,
 * blocks letters, spaces, and symbols before they enter the field.
 */
export function shouldBlockNonDigitKey(event: React.KeyboardEvent<HTMLInputElement>): boolean {
    if (event.ctrlKey || event.metaKey || event.altKey) {
        return false;
    }
    const allowedKeys = new Set([
        'Backspace',
        'Delete',
        'Tab',
        'Escape',
        'Enter',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Home',
        'End',
    ]);
    if (allowedKeys.has(event.key)) {
        return false;
    }
    return !/^\d$/.test(event.key);
}
