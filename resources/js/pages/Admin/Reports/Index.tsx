import { Head, router } from '@inertiajs/react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { KpiCard } from '../../../components/adminty/KpiCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { CustomSelect } from '../../../components/ui/CustomSelect';

interface WaveOption {
    id: number;
    name: string;
    status: string;
}

interface MajorRecap {
    id: number;
    code: string;
    name: string;
    quota: number;
    total_applicants: number;
    verified: number;
    accepted: number;
    reregistered: number;
}

interface ReportsIndexProps {
    waves: WaveOption[];
    selectedWaveId: number | null;
    academicYearName: string;
    summary: {
        total_applicants: number;
        verified: number;
        accepted: number;
        reregistered: number;
        total_quota: number;
    };
    majors: MajorRecap[];
}

export default function ReportsIndex({ waves, selectedWaveId, academicYearName, summary, majors }: ReportsIndexProps) {
    const querySuffix = selectedWaveId ? `?wave_id=${selectedWaveId}` : '';

    return (
        <>
            <Head title="Laporan Excel & PDF" />
            <PageHeader
                title="Laporan & Ekspor Data SPMB"
                description={`Rekapitulasi pendaftar, kuota jurusan, dan hasil seleksi — Tahun Ajaran ${academicYearName}`}
                icon={<FileSpreadsheet className="h-6 w-6" />}
                iconBgClass="bg-[#01a9ac]"
                breadcrumbs={[{ label: 'Operasional SPMB' }, { label: 'Laporan Excel & PDF' }]}
            />

            {/* 4 Adminty Gradient KPI Cards */}
            <div className="mb-6 grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    value={summary.total_applicants}
                    label="Total Pendaftar Terkirim"
                    footerText={`Dari total kuota ${summary.total_quota} kursi`}
                    variant="yellow"
                />
                <KpiCard
                    value={summary.verified}
                    label="Berkas Terverifikasi"
                    footerText="Siap / telah ikut seleksi"
                    variant="green"
                />
                <KpiCard
                    value={summary.accepted}
                    label="Peserta Diterima"
                    footerText="Hasil finalisasi perangkingan"
                    variant="teal"
                />
                <KpiCard
                    value={summary.reregistered}
                    label="Daftar Ulang Sah"
                    footerText="Resmi terverifikasi panitia"
                    variant="pink"
                />
            </div>

            <AdmintyCard
                title="Unduh Laporan Panitia"
                subtitle="Ekspor data pendaftar, rekap kuota per jurusan, dan hasil perangkingan dalam format Excel (.xlsx) atau PDF"
                topBorder="primary"
                className="mb-6"
            >
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div className="w-full max-w-xs">
                        <label className="mb-1.5 block text-[12px] font-semibold">Cakupan Gelombang</label>
                        <CustomSelect
                            value={selectedWaveId ? String(selectedWaveId) : ''}
                            onChange={(val) =>
                                router.get(
                                    '/admin/reports',
                                    { wave_id: val || undefined },
                                    { preserveState: true, replace: true },
                                )
                            }
                            options={[
                                { value: '', label: 'Semua Gelombang' },
                                ...waves.map((w) => ({ value: String(w.id), label: `${w.name} (${w.status})` })),
                            ]}
                        />
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <a
                            href={`/admin/reports/export.xlsx${querySuffix}`}
                            className="inline-flex items-center gap-2 rounded-[2px] bg-[#0ac282] px-5 py-2.5 text-[13px] font-semibold text-white hover:opacity-90"
                        >
                            <Download className="h-4 w-4" />
                            <span>Ekspor Excel Lengkap (.xlsx · 3 Sheet)</span>
                        </a>
                        <a
                            href={`/admin/reports/recap.pdf${querySuffix}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 rounded-[2px] bg-[#404E67] px-5 py-2.5 text-[13px] font-semibold text-white hover:opacity-90"
                        >
                            <FileText className="h-4 w-4" />
                            <span>Unduh Rekap Panitia (.pdf)</span>
                        </a>
                    </div>
                </div>
            </AdmintyCard>

            <AdmintyCard
                title="Rekapitulasi Real-Time per Jurusan / Peminatan"
                subtitle="Ringkasan yang sama persis akan dimasukkan pada Sheet 2 Excel dan dokumen Rekap PDF"
                noPadding
            >
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13px]">
                        <thead>
                            <tr className="border-y border-[var(--border-table)] bg-[var(--surface-canvas)] text-[var(--text-heading)]">
                                <th className="py-3 pr-3 pl-5 font-semibold">Jurusan / Peminatan</th>
                                <th className="px-3 py-3 text-center font-semibold">Daya Tampung</th>
                                <th className="px-3 py-3 text-center font-semibold">Total Peminat</th>
                                <th className="px-3 py-3 text-center font-semibold">Terverifikasi</th>
                                <th className="px-3 py-3 text-center font-semibold">Diterima</th>
                                <th className="px-3 py-3 text-center font-semibold">Daftar Ulang Sah</th>
                                <th className="py-3 pr-5 pl-3 text-right font-semibold">Sisa Kursi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-default)]">
                            {majors.map((m) => (
                                <tr key={m.id}>
                                    <td className="py-3.5 pr-3 pl-5">
                                        <span className="mr-2 rounded bg-[#404E67] px-2 py-0.5 text-[11px] font-bold text-white">
                                            {m.code}
                                        </span>
                                        <span className="font-semibold">{m.name}</span>
                                    </td>
                                    <td className="px-3 py-3.5 text-center font-semibold">{m.quota}</td>
                                    <td className="px-3 py-3.5 text-center">{m.total_applicants}</td>
                                    <td className="px-3 py-3.5 text-center text-[#01a9ac] font-semibold">
                                        {m.verified}
                                    </td>
                                    <td className="px-3 py-3.5 text-center text-[#0ac282] font-bold">{m.accepted}</td>
                                    <td className="px-3 py-3.5 text-center font-semibold">{m.reregistered}</td>
                                    <td className="py-3.5 pr-5 pl-3 text-right font-bold text-[#fe9365]">
                                        {Math.max(0, m.quota - m.accepted)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </AdmintyCard>
        </>
    );
}
