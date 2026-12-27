import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Download, FileText, Printer } from 'lucide-react';
import { PrintableRegistrationForm } from '../../components/spmb/PrintableRegistrationForm';
import type { PrintableFormSheetData } from '../../types/spmb';

interface RegistrationFormPrintProps {
    sheet: PrintableFormSheetData;
    pdfUrl: string;
    backUrl: string;
    backLabel: string;
}

export default function RegistrationFormPrint({ sheet, pdfUrl, backUrl, backLabel }: RegistrationFormPrintProps) {
    const isF4 = sheet.print_config.paper_size === 'f4';
    const pageCss = isF4
        ? `@page { size: 215mm 330mm; margin: ${sheet.print_config.layout_density === 'standard' ? '10mm 11mm' : '7mm 8mm'}; }`
        : `@page { size: 210mm 297mm; margin: ${sheet.print_config.layout_density === 'standard' ? '10mm 11mm' : '7mm 8mm'}; }`;

    return (
        <div className="min-h-screen bg-[#e2e8f0] text-[#0f172a] print:bg-white">
            <Head
                title={
                    sheet.is_blank
                        ? `Cetak Formulir Pendaftaran — ${sheet.school_name}`
                        : `Cetak Formulir ${sheet.registration_number || ''} — ${sheet.school_name}`
                }
            />
            <style>{pageCss}</style>

            {/* Action Toolbar (Hidden when printing) */}
            <div className="sticky top-0 z-30 border-b border-[#cbd5e1] bg-white/95 shadow-sm backdrop-blur-md print:hidden">
                <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2.5 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <Link
                            href={backUrl}
                            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[#cbd5e1] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#334155] hover:border-[#01a9ac] hover:text-[#01a9ac]"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            <span>{backLabel}</span>
                        </Link>
                        <div className="hidden min-w-0 items-center gap-2 sm:flex">
                            <FileText className="h-4 w-4 shrink-0 text-[#01a9ac]" />
                            <span className="truncate text-[13px] font-bold text-[#0f172a]">
                                {sheet.is_blank
                                    ? 'Formulir Pendaftaran SPMB'
                                    : `Formulir ${sheet.registration_number || ''}`}
                            </span>
                            <span className="rounded-full bg-[#01a9ac]/12 px-2 py-0.5 text-[11px] font-bold text-[#018689] uppercase">
                                {isF4 ? 'F4 / Folio' : 'A4'}
                            </span>
                            <span className="rounded-full bg-[#404E67]/12 px-2 py-0.5 text-[11px] font-bold text-[#334155]">
                                {sheet.print_config.layout_density === 'standard' ? 'Standar' : 'Hemat Kertas'}
                            </span>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <a
                            href={pdfUrl}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#404E67] px-3.5 py-2 text-[12.5px] font-semibold text-white hover:opacity-90"
                        >
                            <Download className="h-4 w-4" />
                            <span>Simpan PDF</span>
                        </a>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#01a9ac] px-4 py-2 text-[12.5px] font-bold text-white shadow-sm hover:bg-[#018e91]"
                        >
                            <Printer className="h-4 w-4" />
                            <span>Cetak Sekarang</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Print Canvas */}
            <main className="px-2 py-4 sm:px-6 sm:py-6 print:p-0">
                <PrintableRegistrationForm sheet={sheet} />
            </main>
        </div>
    );
}
