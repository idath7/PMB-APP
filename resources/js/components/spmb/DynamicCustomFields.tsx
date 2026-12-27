import type { CustomFieldValue, CustomFieldValues, FormFieldItem } from '../../types/spmb';
import { CustomSelect } from '../ui/CustomSelect';
import { DateInput } from '../ui/DateInput';
import { NumericInput } from '../ui/NumericInput';
import { ToggleRow } from '../ui/ToggleSwitch';

interface DynamicCustomFieldsProps {
    fields: FormFieldItem[];
    values: CustomFieldValues;
    onChange: (fieldKey: string, value: CustomFieldValue) => void;
    disabled?: boolean;
}

function columnSpanClass(field: FormFieldItem): string {
    if (field.column_width === 'full' || field.field_type === 'textarea' || field.field_type === 'checkbox') {
        return 'md:col-span-6';
    }
    if (field.column_width === 'third') {
        return 'md:col-span-2';
    }
    return 'md:col-span-3';
}

export function DynamicCustomFields({ fields, values, onChange, disabled = false }: DynamicCustomFieldsProps) {
    const customFields = fields.filter((f) => !f.is_system && f.is_visible);
    if (customFields.length === 0) {
        return null;
    }

    return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
            {customFields.map((field) => {
                const rawVal = values[field.field_key] ?? field.default_value ?? '';
                const strVal = typeof rawVal === 'string' ? rawVal : typeof rawVal === 'number' ? String(rawVal) : '';
                const boolVal = Boolean(values[field.field_key]);
                const isDigitsOnly =
                    field.field_type === 'digits' ||
                    field.field_type === 'phone' ||
                    field.input_mask === 'digits_only' ||
                    field.input_mask === 'phone_wa';
                const maxLen =
                    field.max_length && field.max_length > 0
                        ? field.max_length
                        : field.field_type === 'phone'
                          ? 15
                          : undefined;
                const exactLen =
                    field.min_length && field.max_length && field.min_length === field.max_length
                        ? field.max_length
                        : undefined;

                return (
                    <div key={field.id} className={columnSpanClass(field)}>
                        {field.field_type !== 'checkbox' && (
                            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text-heading)]">
                                {field.label}
                                {field.is_required && <span className="ml-1 text-[#fe5d70]">*</span>}
                            </label>
                        )}

                        {field.field_type === 'textarea' ? (
                            <textarea
                                rows={3}
                                disabled={disabled}
                                required={field.is_required}
                                maxLength={maxLen}
                                placeholder={field.placeholder ?? ''}
                                value={strVal}
                                onChange={(e) => onChange(field.field_key, e.target.value)}
                                className="w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                            />
                        ) : isDigitsOnly ? (
                            <NumericInput
                                disabled={disabled}
                                required={field.is_required}
                                maxLength={maxLen}
                                exactLength={exactLen}
                                showCounter={Boolean(exactLen)}
                                placeholder={
                                    field.placeholder ??
                                    (field.field_type === 'phone' ? '08xxxxxxxxxx (hanya angka)' : 'Hanya angka')
                                }
                                value={strVal}
                                onChange={(digits) => onChange(field.field_key, digits)}
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                            />
                        ) : field.field_type === 'email' ? (
                            <input
                                type="email"
                                disabled={disabled}
                                required={field.is_required}
                                maxLength={maxLen}
                                placeholder={field.placeholder ?? 'nama@email.com'}
                                value={strVal}
                                onChange={(e) => onChange(field.field_key, e.target.value)}
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                            />
                        ) : field.field_type === 'number' ? (
                            <input
                                type="number"
                                step="any"
                                disabled={disabled}
                                required={field.is_required}
                                placeholder={field.placeholder ?? ''}
                                value={strVal}
                                onChange={(e) => onChange(field.field_key, e.target.value)}
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                            />
                        ) : field.field_type === 'date' ? (
                            <DateInput
                                disabled={disabled}
                                required={field.is_required}
                                placeholder={field.placeholder ?? undefined}
                                value={strVal}
                                onChange={(iso) => onChange(field.field_key, iso)}
                            />
                        ) : field.field_type === 'select' ? (
                            <CustomSelect
                                disabled={disabled}
                                value={strVal}
                                onChange={(val) => onChange(field.field_key, val)}
                                placeholder={field.placeholder ?? `Pilih ${field.label}...`}
                                options={[
                                    ...(!field.is_required ? [{ value: '', label: '— Tidak dipilih —' }] : []),
                                    ...(field.options_json ?? []).map((opt) => ({
                                        value: opt.value,
                                        label: opt.label,
                                    })),
                                ]}
                            />
                        ) : field.field_type === 'radio' ? (
                            <div className="flex flex-wrap gap-2 pt-0.5">
                                {(field.options_json ?? []).map((opt) => {
                                    const checked = strVal === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            disabled={disabled}
                                            onClick={() => onChange(field.field_key, opt.value)}
                                            className={`min-h-[38px] cursor-pointer rounded-[4px] border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors disabled:opacity-60 ${
                                                checked
                                                    ? 'border-[#01a9ac] bg-[#01a9ac]/12 text-[#01a9ac]'
                                                    : 'border-[var(--border-default)] bg-[var(--surface-input)] text-[var(--text-primary)] hover:border-[#01a9ac]/60'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : field.field_type === 'checkbox' ? (
                            <ToggleRow
                                disabled={disabled}
                                checked={boolVal}
                                onChange={(val) => onChange(field.field_key, val)}
                                stateText={['Ya', 'Tidak']}
                                label={
                                    <>
                                        <span className="text-[13px] font-semibold text-[var(--text-heading)]">
                                            {field.label}
                                            {field.is_required && <span className="ml-1 text-[#fe5d70]">*</span>}
                                        </span>
                                        {field.help_text && (
                                            <span className="mt-0.5 block text-[11.5px] text-[var(--text-muted)]">
                                                {field.help_text}
                                            </span>
                                        )}
                                    </>
                                }
                                className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3"
                            />
                        ) : (
                            <input
                                type="text"
                                disabled={disabled}
                                required={field.is_required}
                                maxLength={maxLen}
                                placeholder={field.placeholder ?? ''}
                                value={strVal}
                                onChange={(e) => onChange(field.field_key, e.target.value)}
                                className="min-h-[40px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-[13px] outline-none focus:border-[#01a9ac] disabled:opacity-60"
                            />
                        )}

                        {field.field_type !== 'checkbox' && field.help_text && (
                            <p className="mt-1 mb-0 text-[11.5px] text-[var(--text-muted)]">{field.help_text}</p>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
