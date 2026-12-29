export type BannerAccentKey = 'teal' | 'emerald' | 'orange' | 'coral' | 'navy' | 'royal' | 'ocean' | 'gold';

export type BannerVisualPattern = 'rings' | 'islamic' | 'arc' | 'diagonal' | 'grid' | 'stars' | 'waves' | 'frame';

export interface BannerAccentSpec {
    key: BannerAccentKey;
    label: string;
    shortLabel: string;
    swatch: string;
    gradient: string;
    badgeBg: string;
    borderHover: string;
    ctaClass: string;
    pattern: BannerVisualPattern;
}

export const BANNER_ACCENT_THEMES: Record<BannerAccentKey, BannerAccentSpec> = {
    teal: {
        key: 'teal',
        label: 'Teal Modern (#01a9ac)',
        shortLabel: 'Teal',
        swatch: 'linear-gradient(135deg, #01a9ac, #233952)',
        gradient: 'from-[#01a9ac] via-[#0d7d8a] to-[#233952]',
        badgeBg: 'bg-[#01a9ac]/15 text-[#01a9ac]',
        borderHover: 'hover:border-[#01a9ac]/60',
        ctaClass: 'text-[#01a9ac] hover:text-[#018e91]',
        pattern: 'rings',
    },
    emerald: {
        key: 'emerald',
        label: 'Hijau Emerald (#0ac282)',
        shortLabel: 'Emerald',
        swatch: 'linear-gradient(135deg, #0ac282, #134443)',
        gradient: 'from-[#0ac282] via-[#0d8b6b] to-[#134443]',
        badgeBg: 'bg-[#0ac282]/15 text-[#0ac282]',
        borderHover: 'hover:border-[#0ac282]/60',
        ctaClass: 'text-[#0ac282] hover:text-[#079665]',
        pattern: 'islamic',
    },
    orange: {
        key: 'orange',
        label: 'Oranye Hangat (#fe9365)',
        shortLabel: 'Oranye',
        swatch: 'linear-gradient(135deg, #fe9365, #404E67)',
        gradient: 'from-[#fe9365] via-[#e26c47] to-[#404E67]',
        badgeBg: 'bg-[#fe9365]/15 text-[#e66f3d]',
        borderHover: 'hover:border-[#fe9365]/60',
        ctaClass: 'text-[#e66f3d] hover:text-[#c95729]',
        pattern: 'arc',
    },
    coral: {
        key: 'coral',
        label: 'Coral Cerah (#fe5d70)',
        shortLabel: 'Coral',
        swatch: 'linear-gradient(135deg, #fe5d70, #3a3652)',
        gradient: 'from-[#fe5d70] via-[#d94763] to-[#3a3652]',
        badgeBg: 'bg-[#fe5d70]/15 text-[#fe5d70]',
        borderHover: 'hover:border-[#fe5d70]/60',
        ctaClass: 'text-[#fe5d70] hover:text-[#df3c50]',
        pattern: 'diagonal',
    },
    navy: {
        key: 'navy',
        label: 'Biru Navy (#404E67)',
        shortLabel: 'Navy',
        swatch: 'linear-gradient(135deg, #404E67, #01a9ac)',
        gradient: 'from-[#404E67] via-[#2b3b57] to-[#01a9ac]',
        badgeBg: 'bg-[#404E67]/15 text-[#404E67] dark:bg-white/15 dark:text-white',
        borderHover: 'hover:border-[#01a9ac]/60',
        ctaClass: 'text-[#01a9ac] hover:text-[#018e91]',
        pattern: 'grid',
    },
    royal: {
        key: 'royal',
        label: 'Ungu Indigo Prestasi (#6d4aff)',
        shortLabel: 'Indigo',
        swatch: 'linear-gradient(135deg, #6d4aff, #24194d)',
        gradient: 'from-[#6d4aff] via-[#4a32a8] to-[#211746]',
        badgeBg: 'bg-[#6d4aff]/15 text-[#6d4aff] dark:text-[#a78bfa]',
        borderHover: 'hover:border-[#6d4aff]/60',
        ctaClass: 'text-[#6d4aff] hover:text-[#5535db] dark:text-[#a78bfa]',
        pattern: 'stars',
    },
    ocean: {
        key: 'ocean',
        label: 'Biru Samudra (#0284c7)',
        shortLabel: 'Samudra',
        swatch: 'linear-gradient(135deg, #0ea5e9, #12335c)',
        gradient: 'from-[#0ea5e9] via-[#0277bd] to-[#12335c]',
        badgeBg: 'bg-[#0284c7]/15 text-[#0284c7] dark:text-[#38bdf8]',
        borderHover: 'hover:border-[#0ea5e9]/60',
        ctaClass: 'text-[#0284c7] hover:text-[#0369a1] dark:text-[#38bdf8]',
        pattern: 'waves',
    },
    gold: {
        key: 'gold',
        label: 'Zamrud & Emas (#b47b19)',
        shortLabel: 'Emas',
        swatch: 'linear-gradient(135deg, #d99b26, #183a2e)',
        gradient: 'from-[#c78d20] via-[#6b5c24] to-[#183a2e]',
        badgeBg: 'bg-[#d99b26]/15 text-[#a66d0c] dark:text-[#facc15]',
        borderHover: 'hover:border-[#d99b26]/60',
        ctaClass: 'text-[#b47b19] hover:text-[#8f5e0c] dark:text-[#facc15]',
        pattern: 'frame',
    },
};

export const BANNER_ACCENT_LIST: BannerAccentSpec[] = Object.values(BANNER_ACCENT_THEMES);

export const BANNER_ACCENT_THEME_OPTIONS = BANNER_ACCENT_LIST.map((theme) => ({
    value: theme.key,
    label: theme.label,
}));

export function resolveBannerAccentTheme(key: string | null | undefined): BannerAccentSpec {
    if (key && key in BANNER_ACCENT_THEMES) {
        return BANNER_ACCENT_THEMES[key as BannerAccentKey];
    }
    return BANNER_ACCENT_THEMES.teal;
}

export type BannerTemplateCategory = 'all' | 'biaya' | 'jadwal' | 'berkas' | 'program' | 'layanan';

export const BANNER_TEMPLATE_CATEGORIES: { key: BannerTemplateCategory; label: string }[] = [
    { key: 'all', label: 'Semua Template' },
    { key: 'biaya', label: 'Biaya & Beasiswa' },
    { key: 'jadwal', label: 'Jadwal & Kuota' },
    { key: 'berkas', label: 'Berkas & Alur' },
    { key: 'program', label: 'Program & Kegiatan' },
    { key: 'layanan', label: 'Layanan & Bantuan' },
];

export interface PortalBannerTemplateItem {
    id: string;
    name: string;
    category: Exclude<BannerTemplateCategory, 'all'>;
    categoryLabel: string;
    summary: string;
    badge: string;
    title: string;
    description: string;
    cta_label: string;
    cta_url: string;
    accent_theme: BannerAccentKey;
}

export interface PortalBannerTemplateContext {
    schoolName: string;
    schoolLevel: string;
    activeWaveName?: string | null;
    activeWaveRange?: string | null;
    paymentModuleEnabled: boolean;
    announcementEnabled: boolean;
    majorSelectionEnabled: boolean;
}

export function buildPortalBannerTemplates(ctx: PortalBannerTemplateContext): PortalBannerTemplateItem[] {
    const school = ctx.schoolName.trim() || 'Sekolah Kami';
    const waveLabel = ctx.activeWaveName || 'Gelombang Aktif';
    const wavePeriodText = ctx.activeWaveRange
        ? `${waveLabel} dibuka pada ${ctx.activeWaveRange}. Segera lengkapi pendaftaran online sebelum masa pendaftaran berakhir.`
        : 'Pantau jadwal pembukaan dan penutupan gelombang pendaftaran secara berkala agar tidak terlewat batas waktu pengisian formulir.';

    return [
        {
            id: 'fee-info',
            name: ctx.paymentModuleEnabled ? 'Informasi Resmi Biaya Pendaftaran' : 'Pendaftaran Gratis (Rp 0)',
            category: 'biaya',
            categoryLabel: 'Biaya & Beasiswa',
            summary: ctx.paymentModuleEnabled
                ? 'Menjelaskan keterbukaan informasi biaya pendaftaran sesuai gelombang.'
                : 'Menonjolkan bahwa pendaftaran calon murid tidak dipungut biaya formulir.',
            badge: ctx.paymentModuleEnabled ? 'Transparansi Biaya' : 'Bebas Biaya',
            title: ctx.paymentModuleEnabled
                ? `Informasi Resmi Biaya Pendaftaran ${school}`
                : 'Pendaftaran Gratis (Rp 0) Tanpa Biaya Formulir',
            description: ctx.paymentModuleEnabled
                ? 'Seluruh rincian biaya pendaftaran tercantum secara jelas pada masing-masing gelombang tanpa pungutan tambahan di luar ketentuan resmi sekolah.'
                : `Pendaftaran murid baru ${school} tidak dipungut biaya formulir. Calon murid dapat membuat akun, mengisi biodata, dan mengunggah berkas secara gratis.`,
            cta_label: ctx.paymentModuleEnabled ? 'Lihat Jadwal & Biaya' : 'Daftar Sekarang',
            cta_url: ctx.paymentModuleEnabled ? '#jadwal' : '/daftar',
            accent_theme: 'emerald',
        },
        {
            id: 'scholarship-award',
            name: 'Beasiswa Prestasi & Keringanan',
            category: 'biaya',
            categoryLabel: 'Biaya & Beasiswa',
            summary: 'Menarik minat calon murid berprestasi akademik, olahraga, seni, maupun tahfidz.',
            badge: 'Program Beasiswa',
            title: 'Apresiasi & Beasiswa bagi Calon Murid Berprestasi',
            description:
                'Tersedia jalur prestasi dan program apresiasi khusus untuk calon murid berprestasi di bidang akademik, olimpiade, seni, olahraga, maupun keagamaan.',
            cta_label: 'Lihat Panduan Jalur',
            cta_url: '#jalur',
            accent_theme: 'royal',
        },
        {
            id: 'wave-deadline',
            name: 'Pengingat Jadwal Gelombang Aktif',
            category: 'jadwal',
            categoryLabel: 'Jadwal & Kuota',
            summary: 'Mendorong pendaftar segera menyelesaikan pendaftaran sebelum penutupan gelombang.',
            badge: waveLabel,
            title: 'Segera Daftar Sebelum Periode Gelombang Berakhir',
            description: wavePeriodText,
            cta_label: 'Lihat Jadwal Gelombang',
            cta_url: '#jadwal',
            accent_theme: 'orange',
        },
        {
            id: 'documents-checklist',
            name: 'Panduan Persiapan Berkas',
            category: 'berkas',
            categoryLabel: 'Berkas & Alur',
            summary: 'Membantu orang tua & calon murid menyiapkan dokumen agar verifikasi lancar.',
            badge: 'Persiapan Berkas',
            title: 'Siapkan KK, Akta Kelahiran & Rapor Sebelum Mendaftar',
            description:
                'Pastikan foto atau pindaian dokumen persyaratan terlihat jelas dan tidak terpotong agar proses verifikasi berkas oleh panitia berlangsung cepat.',
            cta_label: 'Pelajari Alur Daftar',
            cta_url: '#alur',
            accent_theme: 'teal',
        },
        {
            id: 'majors-facilities',
            name: ctx.majorSelectionEnabled ? 'Pilihan Jurusan & Fasilitas' : 'Program & Fasilitas Belajar',
            category: 'program',
            categoryLabel: 'Program & Kegiatan',
            summary: 'Memperkenalkan keunggulan kurikulum, peminatan, dan sarana prasarana sekolah.',
            badge: ctx.majorSelectionEnabled ? 'Jurusan & Peminatan' : 'Program Unggulan',
            title: ctx.majorSelectionEnabled
                ? `Kenali Pilihan Jurusan & Fasilitas Belajar ${school}`
                : `Program Unggulan & Fasilitas Belajar ${school}`,
            description: ctx.majorSelectionEnabled
                ? 'Pilih peminatan yang paling sesuai dengan minat dan rencana masa depan Anda, didukung ruang praktik dan bimbingan guru berpengalaman.'
                : 'Didukung ruang belajar nyaman, pembinaan karakter, serta program pengembangan kompetensi untuk membantu setiap siswa berkembang optimal.',
            cta_label: ctx.majorSelectionEnabled ? 'Lihat Daftar Jurusan' : 'Lihat Program Unggulan',
            cta_url: ctx.majorSelectionEnabled ? '#jurusan' : '#program-unggulan',
            accent_theme: 'navy',
        },
        {
            id: 'extracurricular-life',
            name: 'Ekstrakurikuler & Pembinaan Bakat',
            category: 'program',
            categoryLabel: 'Program & Kegiatan',
            summary: 'Menampilkan suasana sekolah yang aktif, kreatif, dan berprestasi.',
            badge: 'Kehidupan Sekolah',
            title: 'Ekstrakurikuler Aktif & Pengembangan Bakat Siswa',
            description:
                'Beragam kegiatan ekstrakurikuler bidang sains, seni, olahraga, literasi, hingga kepemimpinan untuk mengasah bakat dan karakter peserta didik.',
            cta_label: 'Lihat Keunggulan Kami',
            cta_url: '#keunggulan',
            accent_theme: 'coral',
        },
        {
            id: 'offline-helpdesk',
            name: 'Bantuan Pendaftaran di Sekretariat',
            category: 'layanan',
            categoryLabel: 'Layanan & Bantuan',
            summary: 'Ramah bagi orang tua yang ingin dibantu langsung panitia di lokasi sekolah.',
            badge: 'Layanan Panitia',
            title: 'Butuh Bantuan Daftar Online? Kunjungi Sekretariat SPMB',
            description: `Panitia SPMB ${school} siap membantu proses pembuatan akun, pengisian formulir, hingga pemindaian berkas langsung di ruang layanan sekolah pada jam kerja.`,
            cta_label: 'Lihat Lokasi & Peta',
            cta_url: '#lokasi',
            accent_theme: 'ocean',
        },
        {
            id: 'status-or-faq',
            name: ctx.announcementEnabled ? 'Cek Status Verifikasi Cepat' : 'Pusat Pertanyaan Umum (FAQ)',
            category: 'layanan',
            categoryLabel: 'Layanan & Bantuan',
            summary: ctx.announcementEnabled
                ? 'Akses instan cek perkembangan berkas dan pengumuman penerimaan.'
                : 'Kumpulan jawaban cepat untuk pertanyaan yang paling sering diajukan orang tua.',
            badge: ctx.announcementEnabled ? 'Layanan Transparan' : 'Pusat Informasi',
            title: ctx.announcementEnabled
                ? 'Pantau Status Pendaftaran & Hasil Secara Langsung'
                : `Pertanyaan Umum Seputar Pendaftaran ${school}`,
            description: ctx.announcementEnabled
                ? 'Cukup masukkan Nomor Pendaftaran atau NISN untuk melihat status pemeriksaan berkas dan informasi penerimaan terbaru kapan saja.'
                : 'Temukan penjelasan lengkap seputar syarat usia, tata cara daftar tanpa email, pengunggahan berkas, hingga jadwal daftar ulang di sini.',
            cta_label: ctx.announcementEnabled ? 'Cek Status Sekarang' : 'Baca FAQ Lengkap',
            cta_url: ctx.announcementEnabled ? '/cek-status' : '#faq',
            accent_theme: 'gold',
        },
    ];
}
