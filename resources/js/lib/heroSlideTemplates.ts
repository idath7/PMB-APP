export type HeroSlideThemeKey = 'teal' | 'navy' | 'emerald' | 'warm' | 'royal' | 'crimson' | 'ocean' | 'gold';

export type HeroSlidePattern = 'rings' | 'grid' | 'islamic' | 'arc' | 'stars' | 'diagonal' | 'waves' | 'frame';

export interface HeroSlideThemeSpec {
    key: HeroSlideThemeKey;
    label: string;
    shortLabel: string;
    swatch: string;
    gradient: string;
    scrim: string;
    orbA: string;
    orbB: string;
    pattern: HeroSlidePattern;
}

export const HERO_SLIDE_THEMES: Record<HeroSlideThemeKey, HeroSlideThemeSpec> = {
    teal: {
        key: 'teal',
        label: 'Teal Modern (Standar)',
        shortLabel: 'Teal Modern',
        swatch: 'linear-gradient(135deg, #142338, #018a8d)',
        gradient: 'from-[#142338] via-[#0e4e5c] to-[#018a8d]',
        scrim: 'from-[#0d192a]/92 via-[#0f3443]/72 to-[#016d6f]/45',
        orbA: 'bg-[#01dbdf]/25',
        orbB: 'bg-[#0ac282]/25',
        pattern: 'rings',
    },
    navy: {
        key: 'navy',
        label: 'Biru Navy Akademik',
        shortLabel: 'Navy Akademik',
        swatch: 'linear-gradient(135deg, #11192b, #1a5d7a)',
        gradient: 'from-[#11192b] via-[#243656] to-[#1a5d7a]',
        scrim: 'from-[#0e1525]/92 via-[#1d2d4a]/75 to-[#1a4a66]/45',
        orbA: 'bg-[#2dcee3]/25',
        orbB: 'bg-[#fe8a7d]/20',
        pattern: 'grid',
    },
    emerald: {
        key: 'emerald',
        label: 'Hijau Emerald Islami',
        shortLabel: 'Emerald Islami',
        swatch: 'linear-gradient(135deg, #09221f, #089e6a)',
        gradient: 'from-[#09221f] via-[#0c5243] to-[#089e6a]',
        scrim: 'from-[#071c19]/92 via-[#0a3e33]/74 to-[#077d53]/45',
        orbA: 'bg-[#0df3a3]/22',
        orbB: 'bg-[#01a9ac]/25',
        pattern: 'islamic',
    },
    warm: {
        key: 'warm',
        label: 'Slate & Oranye Hangat',
        shortLabel: 'Oranye Hangat',
        swatch: 'linear-gradient(135deg, #221f36, #d96b43)',
        gradient: 'from-[#221f36] via-[#404E67] to-[#d96b43]',
        scrim: 'from-[#1a182b]/92 via-[#323d54]/74 to-[#b85835]/45',
        orbA: 'bg-[#fe9365]/28',
        orbB: 'bg-[#fe5d70]/22',
        pattern: 'arc',
    },
    royal: {
        key: 'royal',
        label: 'Ungu Indigo Prestasi',
        shortLabel: 'Indigo Prestasi',
        swatch: 'linear-gradient(135deg, #171433, #5b3cc4)',
        gradient: 'from-[#171433] via-[#31256b] to-[#5b3cc4]',
        scrim: 'from-[#120f29]/92 via-[#281e59]/75 to-[#4c30a8]/45',
        orbA: 'bg-[#a78bfa]/25',
        orbB: 'bg-[#38bdf8]/22',
        pattern: 'stars',
    },
    crimson: {
        key: 'crimson',
        label: 'Marun & Karmin Vokasi',
        shortLabel: 'Marun Vokasi',
        swatch: 'linear-gradient(135deg, #26111c, #b4433f)',
        gradient: 'from-[#26111c] via-[#641e36] to-[#b4433f]',
        scrim: 'from-[#1e0d16]/92 via-[#51182c]/74 to-[#983632]/45',
        orbA: 'bg-[#fb7185]/24',
        orbB: 'bg-[#f59e0b]/22',
        pattern: 'diagonal',
    },
    ocean: {
        key: 'ocean',
        label: 'Biru Samudra Digital',
        shortLabel: 'Samudra Digital',
        swatch: 'linear-gradient(135deg, #0b1c36, #0284c7)',
        gradient: 'from-[#0b1c36] via-[#134074] to-[#0284c7]',
        scrim: 'from-[#081529]/92 via-[#0f335c]/74 to-[#0369a1]/45',
        orbA: 'bg-[#38bdf8]/26',
        orbB: 'bg-[#2dd4bf]/22',
        pattern: 'waves',
    },
    gold: {
        key: 'gold',
        label: 'Zamrud & Emas Eksklusif',
        shortLabel: 'Zamrud Emas',
        swatch: 'linear-gradient(135deg, #14221c, #9a6b1f)',
        gradient: 'from-[#14221c] via-[#1f4739] to-[#9a6b1f]',
        scrim: 'from-[#0f1b16]/92 via-[#18382d]/74 to-[#7d5618]/45',
        orbA: 'bg-[#facc15]/22',
        orbB: 'bg-[#34d399]/20',
        pattern: 'frame',
    },
};

export const HERO_SLIDE_THEME_LIST: HeroSlideThemeSpec[] = Object.values(HERO_SLIDE_THEMES);

export const HERO_SLIDE_THEME_OPTIONS = HERO_SLIDE_THEME_LIST.map((theme) => ({
    value: theme.key,
    label: theme.label,
}));

export function resolveHeroSlideTheme(key: string | null | undefined): HeroSlideThemeSpec {
    if (key && key in HERO_SLIDE_THEMES) {
        return HERO_SLIDE_THEMES[key as HeroSlideThemeKey];
    }
    return HERO_SLIDE_THEMES.teal;
}

export type HeroTemplateCategory = 'all' | 'pembukaan' | 'pendaftaran' | 'program' | 'prestasi' | 'layanan';

export const HERO_TEMPLATE_CATEGORIES: { key: HeroTemplateCategory; label: string }[] = [
    { key: 'all', label: 'Semua Template' },
    { key: 'pembukaan', label: 'Pembukaan' },
    { key: 'pendaftaran', label: 'Pendaftaran' },
    { key: 'program', label: 'Program & Karakter' },
    { key: 'prestasi', label: 'Prestasi & Vokasi' },
    { key: 'layanan', label: 'Jadwal & Layanan' },
];

export interface HeroSlideTemplateItem {
    id: string;
    name: string;
    category: Exclude<HeroTemplateCategory, 'all'>;
    categoryLabel: string;
    summary: string;
    badge: string;
    title: string;
    subtitle: string;
    cta_primary_label: string;
    cta_primary_url: string;
    cta_secondary_label: string;
    cta_secondary_url: string;
    theme_preset: HeroSlideThemeKey;
}

export interface HeroSlideTemplateContext {
    schoolName: string;
    schoolLevel: string;
    activeWaveName?: string | null;
    activeWaveRange?: string | null;
    announcementEnabled: boolean;
    selectionEnabled: boolean;
    majorSelectionEnabled: boolean;
}

export function buildHeroSlideTemplates(ctx: HeroSlideTemplateContext): HeroSlideTemplateItem[] {
    const school = ctx.schoolName.trim() || 'Sekolah Kami';
    const levelLabel = ctx.schoolLevel.trim() || 'Sekolah';
    const waveBadge = ctx.activeWaveName ? `${ctx.activeWaveName} Dibuka` : 'Gelombang Pendaftaran Dibuka';
    const wavePeriodLine = ctx.activeWaveRange
        ? `Periode ${ctx.activeWaveName ?? 'pendaftaran'} berlangsung ${ctx.activeWaveRange}. Lengkapi biodata dan unggah berkas sebelum kuota terpenuhi.`
        : 'Pantau jadwal pembukaan gelombang pendaftaran dan segera lengkapi biodata beserta berkas persyaratan sebelum kuota terpenuhi.';

    return [
        {
            id: 'opening-official',
            name: 'Pembukaan Resmi SPMB',
            category: 'pembukaan',
            categoryLabel: 'Pembukaan',
            summary: 'Cocok sebagai slide pertama untuk menyambut calon murid dan orang tua.',
            badge: `Portal Resmi SPMB ${levelLabel}`,
            title: `Penerimaan Murid Baru ${school}`,
            subtitle:
                'Daftarkan putra-putri Anda secara praktis dan transparan. Seluruh informasi jadwal gelombang, syarat berkas, dan panduan pendaftaran tersedia lengkap dalam satu portal.',
            cta_primary_label: 'Daftar Sekarang',
            cta_primary_url: '/daftar',
            cta_secondary_label: ctx.announcementEnabled ? 'Cek Status' : 'Lihat Jadwal',
            cta_secondary_url: ctx.announcementEnabled ? '/cek-status' : '#jadwal',
            theme_preset: 'teal',
        },
        {
            id: 'online-fast',
            name: 'Daftar Online Cepat dari HP',
            category: 'pendaftaran',
            categoryLabel: 'Pendaftaran',
            summary: 'Menonjolkan kemudahan daftar mandiri 24 jam tanpa antre ke sekolah.',
            badge: 'Pendaftaran Online 24 Jam',
            title: 'Daftar Sekolah Mudah, Cepat & Tanpa Antre',
            subtitle:
                'Buat akun pendaftaran, lengkapi formulir biodata, dan unggah dokumen persyaratan langsung dari ponsel atau komputer Anda kapan saja.',
            cta_primary_label: 'Buat Akun Pendaftar',
            cta_primary_url: '/daftar',
            cta_secondary_label: 'Pelajari Alur',
            cta_secondary_url: '#alur',
            theme_preset: 'ocean',
        },
        {
            id: 'majors-programs',
            name: 'Pilihan Jurusan & Peminatan',
            category: 'program',
            categoryLabel: 'Program & Karakter',
            summary: 'Memperkenalkan jurusan, peminatan, dan kurikulum unggulan sekolah.',
            badge: ctx.majorSelectionEnabled ? 'Pilihan Jurusan & Peminatan' : 'Program Pendidikan Unggulan',
            title: `Temukan Bakat & Masa Depanmu di ${school}`,
            subtitle: ctx.majorSelectionEnabled
                ? 'Tersedia beragam pilihan jurusan dan peminatan unggulan dengan pembinaan terarah, fasilitas belajar modern, serta pendampingan guru berpengalaman.'
                : 'Lingkungan belajar yang aktif, pembinaan karakter terpadu, serta beragam kegiatan ekstrakurikuler untuk mengembangkan potensi setiap peserta didik.',
            cta_primary_label: ctx.majorSelectionEnabled ? 'Lihat Jurusan' : 'Program Unggulan',
            cta_primary_url: ctx.majorSelectionEnabled ? '#jurusan' : '#program-unggulan',
            cta_secondary_label: 'Daftar Sekarang',
            cta_secondary_url: '/daftar',
            theme_preset: 'navy',
        },
        {
            id: 'character-madrasah',
            name: 'Generasi Berkarakter & Berakhlak',
            category: 'program',
            categoryLabel: 'Program & Karakter',
            summary: 'Nuansa hijau emerald elegan untuk sekolah berbasis karakter, madrasah, atau pesantren.',
            badge: 'Berilmu & Berakhlak Mulia',
            title: `Membangun Generasi Unggul & Berkarakter Bersama ${school}`,
            subtitle:
                'Memadukan keunggulan akademik, pembinaan akhlak mulia, kedisiplinan, dan lingkungan belajar yang aman serta kondusif bagi tumbuh kembang siswa.',
            cta_primary_label: 'Lihat Program Unggulan',
            cta_primary_url: '#program-unggulan',
            cta_secondary_label: 'Daftar Sekarang',
            cta_secondary_url: '/daftar',
            theme_preset: 'emerald',
        },
        {
            id: 'scholarship-achievement',
            name: 'Jalur Prestasi & Beasiswa',
            category: 'prestasi',
            categoryLabel: 'Prestasi & Vokasi',
            summary: 'Menyoroti apresiasi prestasi akademik, non-akademik, seni, olahraga, atau tahfidz.',
            badge: 'Jalur Prestasi & Apresiasi',
            title: 'Apresiasi Khusus bagi Calon Murid Berprestasi',
            subtitle:
                'Raih kesempatan terbaik melalui jalur prestasi akademik, olahraga, seni, maupun keagamaan. Cek ketentuan dan syarat berkas pendukungnya di sini.',
            cta_primary_label: 'Panduan Jalur',
            cta_primary_url: '#jalur',
            cta_secondary_label: 'Daftar Sekarang',
            cta_secondary_url: '/daftar',
            theme_preset: 'royal',
        },
        {
            id: 'vocational-practice',
            name: 'Kompetensi Praktik & Siap Masa Depan',
            category: 'prestasi',
            categoryLabel: 'Prestasi & Vokasi',
            summary: 'Nuansa tegas marun untuk SMK, kelas vokasi, maupun program keterampilan terapan.',
            badge: 'Kompetensi & Keterampilan',
            title: `Belajar Praktis dengan Fasilitas Modern di ${school}`,
            subtitle:
                'Didukung laboratorium praktik, proyek kolaboratif, dan pembinaan kompetensi nyata agar lulusan siap melanjutkan pendidikan maupun berkarya.',
            cta_primary_label: 'Keunggulan Sekolah',
            cta_primary_url: '#keunggulan',
            cta_secondary_label: 'Daftar Sekarang',
            cta_secondary_url: '/daftar',
            theme_preset: 'crimson',
        },
        {
            id: 'wave-schedule',
            name: 'Info Gelombang & Jadwal Aktif',
            category: 'layanan',
            categoryLabel: 'Jadwal & Layanan',
            summary: 'Mendorong pendaftar segera mendaftar sebelum jadwal gelombang berakhir.',
            badge: waveBadge,
            title: 'Segera Amankan Kursi Pendaftaran Anda',
            subtitle: wavePeriodLine,
            cta_primary_label: 'Daftar Sekarang',
            cta_primary_url: '/daftar',
            cta_secondary_label: 'Lihat Jadwal Gelombang',
            cta_secondary_url: '#jadwal',
            theme_preset: 'warm',
        },
        {
            id: 'transparency-helpdesk',
            name: 'Transparansi & Layanan Panitia',
            category: 'layanan',
            categoryLabel: 'Jadwal & Layanan',
            summary: 'Nuansa zamrud-emas eksklusif untuk cek status, FAQ, dan panduan bantuan panitia.',
            badge: ctx.selectionEnabled ? 'Transparan & Terverifikasi QR' : 'Layanan Informasi Panitia',
            title: ctx.announcementEnabled
                ? 'Pantau Status Pendaftaran & Informasi Secara Langsung'
                : 'Butuh Panduan Pendaftaran? Panitia Siap Membantu',
            subtitle: ctx.announcementEnabled
                ? 'Cek perkembangan verifikasi berkas, cetak kartu pendaftaran ber-QR resmi, atau baca panduan pertanyaan umum langsung dari portal.'
                : 'Temukan jawaban cepat pada daftar pertanyaan umum (FAQ), lihat lokasi sekolah di peta, atau hubungi layanan Helpdesk WhatsApp panitia.',
            cta_primary_label: ctx.announcementEnabled ? 'Cek Status Sekarang' : 'Tanya Jawab (FAQ)',
            cta_primary_url: ctx.announcementEnabled ? '/cek-status' : '#faq',
            cta_secondary_label: 'Lokasi Sekolah',
            cta_secondary_url: '#lokasi',
            theme_preset: 'gold',
        },
    ];
}
