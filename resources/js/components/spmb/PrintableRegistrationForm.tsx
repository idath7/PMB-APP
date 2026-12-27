import { Check, Square } from 'lucide-react';
import type { PrintableFormSheetData, PrintFormConfigData } from '../../types/spmb';

interface PrintableRegistrationFormProps {
    sheet: PrintableFormSheetData;
    overrideConfig?: PrintFormConfigData;
    preview?: boolean;
}

function resolveLogoUrl(source: string, customUrl: string | null, sheet: PrintableFormSheetData): string | null {
    if (source === 'school') return sheet.school_logo_url;
    if (source === 'app') return sheet.app_logo_url;
    if (source === 'custom') return customUrl;
    return null;
}

function PrintCheckbox({ checked = false }: { checked?: boolean }) {
    if (checked) {
        return (
            <span className="inline-flex h-[11px] w-[11px] shrink-0 items-center justify-center rounded-[1px] border border-[#01a9ac] bg-[#01a9ac]/10 text-[#01a9ac]">
                <Check className="h-[8px] w-[8px]" strokeWidth={3.5} />
            </span>
        );
    }
    return <Square className="h-[11px] w-[11px] shrink-0 text-[#475569]" strokeWidth={1.6} />;
}

/**
 * Precision paper-saving registration form sheet (A4 / F4).
 * Always renders crisp dark ink on pure white paper regardless of app Light/Dark mode.
 */
export function PrintableRegistrationForm({ sheet, overrideConfig, preview = false }: PrintableRegistrationFormProps) {
    const cfg = overrideConfig ?? sheet.print_config;
    const isCompact = cfg.layout_density !== 'standard';
    const isF4 = cfg.paper_size === 'f4';

    const leftLogoUrl = resolveLogoUrl(cfg.kop_left_logo_source, cfg.kop_left_custom_url, sheet);
    const rightLogoUrl = resolveLogoUrl(cfg.kop_right_logo_source, cfg.kop_right_custom_url, sheet);

    const kopLine1 = (cfg.kop_line_1 ?? '').trim();
    const kopLine2 = (cfg.kop_line_2 ?? '').trim() || sheet.school_name;
    const kopLine3 = (cfg.kop_line_3 ?? '').trim();
    const defaultLine4 = [sheet.school_address, sheet.school_phone, sheet.school_email]
        .filter((s) => s && s.trim().length > 0)
        .join(' · ');
    const kopLine4 = (cfg.kop_line_4 ?? '').trim() || defaultLine4;

    const logoPx = Math.min(72, Math.max(42, Number(cfg.kop_logo_size_px) || 54));
    const bannerH = Math.min(130, Math.max(60, Number(cfg.kop_banner_height_px) || 88));

    const sigCols = cfg.signature_columns === 2 ? 2 : 3;
    const cityLabel = (cfg.signature_city ?? '').trim() || '........................';
    const sigDate = sheet.is_blank ? '............................' : sheet.generated_at;

    return (
        <div
            className={`spmb-print-sheet mx-auto bg-white text-[#111827] ${
                preview
                    ? 'rounded-lg border border-[#cbd5e1] p-4 shadow-sm'
                    : 'rounded-sm border border-[#cbd5e1] shadow-md print:border-0 print:shadow-none'
            }`}
            style={{
                maxWidth: isF4 ? '215mm' : '210mm',
                padding: preview ? (isCompact ? '14px 16px' : '18px 20px') : isCompact ? '9mm 10mm' : '12mm 13mm',
                fontSize: isCompact ? '10px' : '11px',
                lineHeight: isCompact ? '1.3' : '1.4',
            }}
        >
            {/* 1. KOP SURAT */}
            {cfg.kop_mode === 'image' && cfg.kop_banner_url ? (
                <div className="mb-2 border-b border-[#cbd5e1] pb-1.5">
                    <img
                        src={cfg.kop_banner_url}
                        alt="Kop Surat Sekolah"
                        style={{ maxHeight: `${bannerH}px` }}
                        className="mx-auto block w-full object-contain"
                    />
                </div>
            ) : cfg.kop_mode === 'minimal' ? (
                <div className="mb-2 flex items-baseline justify-between gap-3 border-b-2 border-[#334155] pb-1">
                    <div className="text-[13px] font-extrabold tracking-tight text-[#0f172a]">{kopLine2}</div>
                    <div className="shrink-0 text-[9.5px] font-medium text-[#475569]">
                        NPSN {sheet.school_npsn} · TA {sheet.academic_year_name}
                    </div>
                </div>
            ) : (
                <div
                    className={`mb-2 pb-1.5 ${
                        cfg.kop_divider_style === 'accent'
                            ? 'border-b-[3px] border-[#01a9ac]'
                            : cfg.kop_divider_style === 'single'
                              ? 'border-b border-[#1e293b]'
                              : 'border-b-[3px] border-double border-[#0f172a]'
                    }`}
                >
                    <div className="flex items-center justify-between gap-3">
                        {leftLogoUrl ? (
                            <img
                                src={leftLogoUrl}
                                alt="Logo Kiri"
                                style={{ width: `${logoPx}px`, height: `${logoPx}px` }}
                                className="shrink-0 object-contain"
                            />
                        ) : (
                            cfg.kop_align === 'center' &&
                            rightLogoUrl && <div style={{ width: `${logoPx}px` }} className="shrink-0" />
                        )}

                        <div className={`min-w-0 flex-1 ${cfg.kop_align === 'left' ? 'text-left' : 'text-center'}`}>
                            {kopLine1 && (
                                <div className="text-[9.5px] font-bold tracking-wide text-[#334155] uppercase">
                                    {kopLine1}
                                </div>
                            )}
                            <div className="text-[14.5px] leading-tight font-extrabold tracking-tight text-[#0f172a]">
                                {kopLine2}
                            </div>
                            {kopLine3 && <div className="text-[9px] font-semibold text-[#334155]">{kopLine3}</div>}
                            {kopLine4 && <div className="text-[8.5px] text-[#475569]">{kopLine4}</div>}
                        </div>

                        {rightLogoUrl ? (
                            <img
                                src={rightLogoUrl}
                                alt="Logo Kanan"
                                style={{ width: `${logoPx}px`, height: `${logoPx}px` }}
                                className="shrink-0 object-contain"
                            />
                        ) : (
                            cfg.kop_align === 'center' &&
                            leftLogoUrl && <div style={{ width: `${logoPx}px` }} className="shrink-0" />
                        )}
                    </div>
                </div>
            )}

            {/* 2. TITLE + INLINE PAS FOTO 3x4 */}
            <div className="mb-2 flex items-start gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                    <div>
                        <h1 className="m-0 text-[13px] font-extrabold tracking-tight text-[#0f172a]">
                            {cfg.print_form_title || 'FORMULIR PENDAFTARAN MURID BARU (SPMB)'}
                        </h1>
                        <div className="text-[9.5px] font-bold text-[#018689]">
                            {sheet.is_blank
                                ? `TAHUN AJARAN ${sheet.academic_year_name}`
                                : `No. ${sheet.registration_number || '-'} · TA ${sheet.academic_year_name} · ${sheet.status_label || '-'}`}
                        </div>
                        {cfg.print_form_subtitle && (
                            <div className="text-[8.5px] text-[#475569]">{cfg.print_form_subtitle}</div>
                        )}
                    </div>

                    {sheet.is_blank ? (
                        <div className="space-y-1 rounded border border-[#cbd5e1] bg-[#f8fafc] px-2 py-1.5 text-[8.8px]">
                            {sheet.available_waves.length > 0 && (
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                    <span className="w-[62px] shrink-0 font-bold text-[#334155]">Gelombang:</span>
                                    {sheet.available_waves.slice(0, 4).map((w) => (
                                        <span key={w.code} className="inline-flex items-center gap-1">
                                            <PrintCheckbox />
                                            <span>{w.label}</span>
                                        </span>
                                    ))}
                                </div>
                            )}
                            {sheet.available_tracks.length > 0 && (
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                    <span className="w-[62px] shrink-0 font-bold text-[#334155]">Jalur:</span>
                                    {sheet.available_tracks.slice(0, 5).map((t) => (
                                        <span key={t.code} className="inline-flex items-center gap-1">
                                            <PrintCheckbox />
                                            <span>{t.label}</span>
                                        </span>
                                    ))}
                                </div>
                            )}
                            {sheet.available_majors.length > 0 && (
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span className="w-[62px] shrink-0 font-bold text-[#334155]">Jurusan:</span>
                                    <span>
                                        Pil. 1: <span className="inline-block w-14 border-b border-[#64748b]" /> · Pil.
                                        2: <span className="inline-block w-14 border-b border-[#64748b]" />
                                    </span>
                                    <span className="text-[8px] text-[#475569]">
                                        ({sheet.available_majors.map((m) => m.code).join(' / ')})
                                    </span>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="rounded border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-1.5 text-[9.2px]">
                            <div>
                                <strong>Gelombang:</strong> {sheet.wave_name || '-'} &nbsp;|&nbsp;{' '}
                                <strong>Jalur:</strong> {sheet.track_name || '-'}
                            </div>
                            <div className="mt-0.5">
                                <strong>Pilihan Jurusan:</strong> {sheet.major_choices_summary || '-'}
                            </div>
                        </div>
                    )}
                </div>

                {cfg.show_photo_box && (
                    <div
                        className="flex shrink-0 flex-col items-center justify-center rounded-sm border border-[#475569] bg-[#f8fafc] text-center text-[8.5px] font-bold text-[#475569]"
                        style={{
                            width: isCompact ? '20mm' : '24mm',
                            height: isCompact ? '26mm' : '31mm',
                        }}
                    >
                        <span>PAS FOTO</span>
                        <span className="font-normal">3 × 4 cm</span>
                    </div>
                )}
            </div>

            {/* 3. DYNAMIC FORM SECTIONS (Smart 6-col packing: third=2, half=3, full=6) */}
            <div className={isCompact ? 'space-y-1.5' : 'space-y-2.5'}>
                {sheet.sections.map((section, secIdx) => {
                    const letter = String.fromCharCode(65 + Math.min(25, secIdx));
                    return (
                        <div key={section.key}>
                            <div className="mb-1 border-l-[3px] border-[#01a9ac] bg-[#e2e8f0]/75 px-2 py-0.5 text-[9.5px] font-extrabold tracking-wide text-[#0f172a] uppercase">
                                {letter}. {section.title}
                            </div>

                            <div className="grid grid-cols-6 gap-x-2.5 gap-y-1">
                                {section.fields.map((field) => {
                                    const spanClass =
                                        field.field_type === 'textarea' || field.column_width === 'full'
                                            ? 'col-span-6'
                                            : field.column_width === 'third'
                                              ? 'col-span-3 sm:col-span-2'
                                              : 'col-span-6 sm:col-span-3';
                                    return (
                                        <div key={field.field_key} className={`${spanClass} min-w-0`}>
                                            <div className="truncate text-[8px] font-bold text-[#475569]">
                                                {field.label}
                                                {sheet.is_blank && field.is_required ? ' *' : ''}
                                            </div>
                                            {sheet.is_blank ? (
                                                field.options.length > 0 ? (
                                                    <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 pb-0.5 text-[8.5px]">
                                                        {field.options.slice(0, 6).map((opt) => (
                                                            <span
                                                                key={opt}
                                                                className="inline-flex items-center gap-0.5"
                                                            >
                                                                <PrintCheckbox />
                                                                <span>{opt}</span>
                                                            </span>
                                                        ))}
                                                    </div>
                                                ) : field.field_type === 'checkbox' ? (
                                                    <div className="mt-0.5 flex items-center gap-3 pb-0.5 text-[8.5px]">
                                                        <span className="inline-flex items-center gap-0.5">
                                                            <PrintCheckbox />
                                                            <span>Ya</span>
                                                        </span>
                                                        <span className="inline-flex items-center gap-0.5">
                                                            <PrintCheckbox />
                                                            <span>Tidak</span>
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <div
                                                        className={`border-b border-[#94a3b8] ${
                                                            field.field_type === 'textarea'
                                                                ? isCompact
                                                                    ? 'h-7'
                                                                    : 'h-9'
                                                                : isCompact
                                                                  ? 'h-[12px]'
                                                                  : 'h-[15px]'
                                                        }`}
                                                    />
                                                )
                                            ) : (
                                                <div
                                                    className={`border-b border-[#cbd5e1] pb-[1px] text-[9.5px] font-medium break-words text-[#0f172a] ${
                                                        field.field_type === 'textarea' ? 'min-h-[20px]' : ''
                                                    }`}
                                                >
                                                    {field.value.trim() ? field.value : '-'}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* 4. COMPACT 2-COLUMN DOCUMENT CHECKLIST */}
            {cfg.show_document_checklist && sheet.documents.length > 0 && (
                <div className="spmb-print-avoid-break mt-2">
                    <div className="mb-1 border-l-[3px] border-[#01a9ac] bg-[#e2e8f0]/75 px-2 py-0.5 text-[9.5px] font-extrabold tracking-wide text-[#0f172a] uppercase">
                        Kelengkapan Berkas Persyaratan
                    </div>
                    <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 text-[8.8px] sm:grid-cols-2">
                        {sheet.documents.map((doc, idx) => (
                            <div key={`${doc.label}-${idx}`} className="flex items-center gap-1.5">
                                <PrintCheckbox checked={!sheet.is_blank && Boolean(doc.uploaded_status)} />
                                <span className="truncate">
                                    {doc.label}{' '}
                                    <span className="text-[#475569]">
                                        {doc.uploaded_status
                                            ? `(${doc.uploaded_status})`
                                            : doc.is_required
                                              ? '(Wajib)'
                                              : '(Opsional)'}
                                    </span>
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 5. DECLARATION + QR + SIGNATURES */}
            {(cfg.show_declaration || (!sheet.is_blank && cfg.show_qr_code && sheet.qr_svg)) && (
                <div className="spmb-print-avoid-break mt-2 flex items-start justify-between gap-3 border-t border-[#e2e8f0] pt-1.5">
                    {cfg.show_declaration && (
                        <p className="m-0 flex-1 text-[8.5px] leading-snug text-[#334155]">
                            <strong>PERNYATAAN:</strong> {sheet.declaration_text}
                        </p>
                    )}
                    {!sheet.is_blank && cfg.show_qr_code && sheet.qr_svg && (
                        <div className="flex shrink-0 flex-col items-center">
                            <div
                                className="h-[52px] w-[52px] overflow-hidden rounded border border-[#cbd5e1] bg-white p-0.5 [&_svg]:h-full [&_svg]:w-full"
                                dangerouslySetInnerHTML={{ __html: sheet.qr_svg }}
                            />
                            {sheet.qr_validation_code && (
                                <span className="mt-0.5 font-mono text-[6.5px] text-[#475569]">
                                    {sheet.qr_validation_code}
                                </span>
                            )}
                        </div>
                    )}
                </div>
            )}

            {cfg.show_signature_block && (
                <div className="spmb-print-avoid-break mt-2 pt-1 text-[9px]">
                    <div className={`grid gap-2 ${sigCols === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                        <div className={sigCols === 2 ? 'col-start-2 text-center' : 'col-start-3 text-center'}>
                            {cityLabel}, {sigDate}
                        </div>
                    </div>
                    <div className={`mt-1 grid gap-2 text-center ${sigCols === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                        <div>
                            <div className="text-[#334155]">{cfg.signature_left_label}</div>
                            <div className={isCompact ? 'h-9' : 'h-12'} />
                            <div className="font-bold text-[#0f172a]">
                                ({' '}
                                {sigCols === 2
                                    ? sheet.applicant_name_for_sig || '........................'
                                    : sheet.parent_name_for_sig || '........................'}{' '}
                                )
                            </div>
                        </div>
                        {sigCols === 3 && (
                            <div>
                                <div className="text-[#334155]">{cfg.signature_center_label}</div>
                                <div className={isCompact ? 'h-9' : 'h-12'} />
                                <div className="font-bold text-[#0f172a]">
                                    ( {sheet.applicant_name_for_sig || '........................'} )
                                </div>
                            </div>
                        )}
                        <div>
                            <div className="text-[#334155]">{cfg.signature_right_label}</div>
                            <div className={isCompact ? 'h-9' : 'h-12'} />
                            <div className="font-bold text-[#0f172a]">( ........................ )</div>
                        </div>
                    </div>
                </div>
            )}

            {/* 6. FOOTER */}
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#cbd5e1] pt-1 text-[7.8px] text-[#64748b]">
                <span className="truncate">
                    {(cfg.footer_note ?? '').trim() || 'Formulir Resmi Sistem Pendaftaran Murid Baru (SPMB)'}
                </span>
                <span className="shrink-0">Dicetak: {sheet.generated_at}</span>
            </div>
        </div>
    );
}
