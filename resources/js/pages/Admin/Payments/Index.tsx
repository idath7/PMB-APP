import { Head, Link, router } from '@inertiajs/react';
import { CheckCircle2, CreditCard, Download, Loader2, RotateCcw, Search, X, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DataPagination } from '../../../components/ui/DataPagination';
import { usePermission } from '../../../hooks/usePermission';
import { useDateFormat } from '../../../lib/datetime';
import type { PaginatedData } from '../../../types/spmb';

interface PaymentQueueRow {
    invoice_id: number;
    invoice_number: string;
    purpose: string;
    amount: string;
    invoice_status: string;
    registration_id: number;
    registration_number: string | null;
    applicant_name: string;
    applicant_status: string;
    latest_payment_id: number | null;
    external_reference: string | null;
    has_proof: boolean;
    rejection_reason: string | null;
    paid_at: string | null;
    created_at: string;
}

interface PaymentsIndexProps {
    paymentModuleEnabled: boolean;
    rows: PaginatedData<PaymentQueueRow>;
    statusFilter: string;
    filters: {
        status: string;
        q: string;
        per_page: number;
    };
}

export default function PaymentsIndex({ paymentModuleEnabled, rows, statusFilter, filters }: PaymentsIndexProps) {
    const { can } = usePermission();
    const { formatDateTime } = useDateFormat();
    const [rejectReasons, setRejectReasons] = useState<Record<number, string>>({});
    const [status, setStatus] = useState(statusFilter || 'all');
    const [q, setQ] = useState(filters?.q || '');
    const [perPage, setPerPage] = useState(filters?.per_page || rows.per_page || 25);
    const [loading, setLoading] = useState(false);

    const isFirstSearchMount = useRef(true);
    const items = rows.data;

    useEffect(() => {
        setStatus(statusFilter || 'all');
        setQ(filters?.q || '');
        setPerPage(filters?.per_page || rows.per_page || 25);
    }, [statusFilter, filters?.q, filters?.per_page, rows.per_page]);

    function visit(overrides?: { status?: string; q?: string; per_page?: number; page?: number }) {
        const nextStatus = overrides?.status ?? status;
        const nextQ = (overrides?.q ?? q).trim();
        const nextPerPage = overrides?.per_page ?? perPage;
        const nextPage = overrides?.page ?? 1;

        router.get(
            '/admin/payments',
            {
                status: nextStatus !== 'all' ? nextStatus : undefined,
                q: nextQ || undefined,
                per_page: nextPerPage !== 25 ? nextPerPage : undefined,
                page: nextPage > 1 ? nextPage : undefined,
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    }

    useEffect(() => {
        if (isFirstSearchMount.current) {
            isFirstSearchMount.current = false;
            return;
        }
        if (q.trim() === (filters?.q || '').trim()) {
            return;
        }
        const timer = window.setTimeout(() => {
            visit({ q, page: 1 });
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'Enter') {
            event.preventDefault();
            visit({ q, page: 1 });
        }
    }

    const hasActiveFilter = Boolean((status && status !== 'all') || q.trim());

    function verifyPayment(paymentId: number, action: 'approve' | 'reject') {
        router.put(
            `/admin/payments/${paymentId}/verify`,
            {
                action,
                rejection_reason: action === 'reject' ? rejectReasons[paymentId] || '' : null,
            },
            { preserveScroll: true },
        );
    }

    return (
        <>
            <Head title="Pembayaran" />
            <PageHeader
                title="Pembayaran & Verifikasi Bukti Transfer"
                description="Modul opsional bendahara SPMB. Secara default seluruh pendaftaran bersifat Gratis (Rp 0)."
                icon={<CreditCard className="h-6 w-6" />}
                iconBgClass="bg-[#0ac282]"
                breadcrumbs={[{ label: 'Operasional SPMB' }, { label: 'Pembayaran' }]}
            />

            {!paymentModuleEnabled && (
                <div className="mb-6 rounded-[5px] border-l-4 border-[#fe9365] bg-[var(--surface-card)] p-4 text-[13px] shadow-sm">
                    Modul pembayaran sekolah saat ini berstatus <strong>NONAKTIF (Gratis Rp 0)</strong>. Anda dapat
                    mengaktifkannya kapan saja di halaman{' '}
                    <Link href="/admin/settings" className="font-semibold text-[#01a9ac] hover:underline">
                        Pengaturan
                    </Link>
                    .
                </div>
            )}

            <AdmintyCard
                title={`Antrean Tagihan & Bukti Bayar (${rows.total.toLocaleString('id-ID')})`}
                subtitle="Filter berjalan otomatis saat nomor tagihan, nama siswa, atau status diubah"
                noPadding
            >
                <div className="border-y border-[var(--border-default)] bg-[var(--surface-canvas)]/70 px-4 py-3.5 sm:px-5">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        <div className="relative sm:col-span-6 lg:col-span-7">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                            <input
                                type="text"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                onKeyDown={handleSearchKeyDown}
                                placeholder="Cari nomor tagihan, nama, NISN, No. Daftar..."
                                className="min-h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-1.5 pr-14 pl-8 text-[12.5px] outline-none focus:border-[#01a9ac]"
                            />
                            <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
                                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#01a9ac]" />}
                                {q && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setQ('');
                                            visit({ q: '', page: 1 });
                                        }}
                                        aria-label="Hapus kata kunci"
                                        className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[#fe5d70]"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="sm:col-span-4 lg:col-span-4">
                            <CustomSelect
                                size="sm"
                                value={status}
                                onChange={(val) => {
                                    setStatus(val);
                                    visit({ status: val, page: 1 });
                                }}
                                options={[
                                    { value: 'all', label: 'Semua Status' },
                                    { value: 'waiting_verification', label: 'Menunggu Verifikasi' },
                                    { value: 'unpaid', label: 'Belum Dibayar' },
                                    { value: 'paid', label: 'Lunas' },
                                ]}
                                ariaLabel="Filter status pembayaran"
                            />
                        </div>

                        <div className="flex items-center sm:col-span-2 lg:col-span-1 sm:justify-end">
                            {hasActiveFilter && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setStatus('all');
                                        setQ('');
                                        visit({ status: 'all', q: '', page: 1 });
                                    }}
                                    className="inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:border-[#fe5d70] hover:text-[#fe5d70] sm:w-auto"
                                    title="Reset filter"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span className="sm:hidden">Reset Filter</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {items.length === 0 ? (
                    <div className="px-6 py-10 text-center text-[13px] text-[var(--text-muted)]">
                        Belum ada tagihan pembayaran pada filter ini.
                    </div>
                ) : (
                    <div className={`overflow-x-auto transition-opacity duration-150 ${loading ? 'opacity-65' : ''}`}>
                        <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                            <thead>
                                <tr className="border-b border-[var(--border-table)] bg-[var(--surface-canvas)] text-[var(--text-heading)]">
                                    <th className="py-3 pr-3 pl-5 font-semibold">Tagihan / Pendaftar</th>
                                    <th className="px-3 py-3 font-semibold">Nominal</th>
                                    <th className="px-3 py-3 font-semibold">Bukti Transfer</th>
                                    <th className="px-3 py-3 font-semibold">Status</th>
                                    <th className="py-3 pr-5 pl-3 text-right font-semibold">Aksi Bendahara</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-default)]">
                                {items.map((row) => (
                                    <tr key={row.invoice_id}>
                                        <td className="py-3.5 pr-3 pl-5">
                                            <div className="font-mono text-[12px] font-bold text-[#01a9ac]">
                                                {row.invoice_number}
                                            </div>
                                            <div className="font-semibold">{row.applicant_name}</div>
                                            <div className="text-[11px] text-[var(--text-muted)]">
                                                {row.registration_number || `#${row.registration_id}`}
                                            </div>
                                        </td>
                                        <td className="px-3 py-3.5 font-bold whitespace-nowrap">
                                            Rp {Number(row.amount).toLocaleString('id-ID')}
                                        </td>
                                        <td className="px-3 py-3.5">
                                            {row.latest_payment_id && row.has_proof ? (
                                                <div className="space-y-1">
                                                    <a
                                                        href={`/admin/payments/${row.latest_payment_id}/proof`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#01a9ac] hover:underline"
                                                    >
                                                        <Download className="h-3.5 w-3.5" />
                                                        <span>Lihat Bukti</span>
                                                    </a>
                                                    {row.external_reference && (
                                                        <div className="text-[11px] text-[var(--text-muted)]">
                                                            Ref: {row.external_reference}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-[12px] text-[var(--text-muted)]">
                                                    Belum unggah bukti
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-3 py-3.5">
                                            <span
                                                className={`inline-block rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold text-white uppercase ${
                                                    row.invoice_status === 'paid'
                                                        ? 'bg-[#0ac282]'
                                                        : row.invoice_status === 'waiting_verification'
                                                          ? 'bg-[#fe9365]'
                                                          : 'bg-[#919aa3]'
                                                }`}
                                            >
                                                {row.invoice_status}
                                            </span>
                                        </td>
                                        <td className="py-3.5 pr-5 pl-3 text-right">
                                            {can('payments.verify') &&
                                            row.latest_payment_id &&
                                            row.invoice_status !== 'paid' ? (
                                                <div className="flex flex-wrap items-center justify-end gap-2">
                                                    <input
                                                        type="text"
                                                        value={rejectReasons[row.latest_payment_id] ?? ''}
                                                        onChange={(e) =>
                                                            setRejectReasons((prev) => ({
                                                                ...prev,
                                                                [row.latest_payment_id as number]: e.target.value,
                                                            }))
                                                        }
                                                        placeholder="Alasan jika tolak..."
                                                        className="w-36 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-2 py-1 text-[11px]"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            verifyPayment(row.latest_payment_id as number, 'approve')
                                                        }
                                                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#0ac282] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        <span>Setujui Lunas</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            verifyPayment(row.latest_payment_id as number, 'reject')
                                                        }
                                                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#fe5d70] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
                                                    >
                                                        <XCircle className="h-3.5 w-3.5" />
                                                        <span>Tolak</span>
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className="text-[12px] text-[var(--text-muted)]">
                                                    {row.paid_at ? `Lunas · ${formatDateTime(row.paid_at)}` : '—'}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <DataPagination
                    meta={{
                        current_page: rows.current_page,
                        last_page: rows.last_page,
                        per_page: perPage,
                        total: rows.total,
                        from: rows.from,
                        to: rows.to,
                    }}
                    loading={loading}
                    itemLabel="tagihan"
                    onPageChange={(page) => visit({ page })}
                    onPerPageChange={(nextPerPage) => {
                        setPerPage(nextPerPage);
                        visit({ per_page: nextPerPage, page: 1 });
                    }}
                />
            </AdmintyCard>
        </>
    );
}
