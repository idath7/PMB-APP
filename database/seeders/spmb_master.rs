use std::collections::HashMap;

use laravel::db::seeder;
use laravel::model::create;
use laravel::numeric::Decimal;
use laravel::time::civil::Date;

use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, Major, TrackDocumentRequirement, TrackMajorQuota,
    TrackScoringComponent,
};

#[seeder]
pub async fn spmb_master() -> laravel::Result<()> {
    let year = if let Some(existing) = AcademicYear::query()
        .filter(AcademicYear::name.eq("2027/2028"))
        .first()
        .await?
    {
        existing
    } else {
        create!(AcademicYear {
            name: "2027/2028".to_owned(),
            is_active: true,
            description: Some("Tahun Ajaran SPMB 2027/2028".to_owned()),
        })
        .await?
    };

    let zero: Decimal = "0.00".parse()?;

    let wave1 = if let Some(existing) = AdmissionWave::query()
        .filter(AdmissionWave::academic_year_id.eq(year.id) & AdmissionWave::code.eq("GEL-1"))
        .first()
        .await?
    {
        existing
    } else {
        create!(AdmissionWave {
            academic_year_id: year.id,
            code: "GEL-1".to_owned(),
            name: "Gelombang 1 (Utama)".to_owned(),
            registration_start_date: "2027-06-01".parse::<Date>()?,
            registration_end_date: "2027-06-30".parse::<Date>()?,
            announcement_date: Some("2027-07-05".parse::<Date>()?),
            reregistration_start_date: Some("2027-07-06".parse::<Date>()?),
            reregistration_end_date: Some("2027-07-10".parse::<Date>()?),
            is_paid_registration: false,
            registration_fee: zero.clone(),
            is_paid_reregistration: false,
            reregistration_fee: zero.clone(),
            status: "open".to_owned(),
        })
        .await?
    };

    if AdmissionWave::query()
        .filter(AdmissionWave::academic_year_id.eq(year.id) & AdmissionWave::code.eq("GEL-2"))
        .first()
        .await?
        .is_none()
    {
        create!(AdmissionWave {
            academic_year_id: year.id,
            code: "GEL-2".to_owned(),
            name: "Gelombang 2 (Susulan)".to_owned(),
            registration_start_date: "2027-07-12".parse::<Date>()?,
            registration_end_date: "2027-07-20".parse::<Date>()?,
            announcement_date: Some("2027-07-23".parse::<Date>()?),
            reregistration_start_date: Some("2027-07-24".parse::<Date>()?),
            reregistration_end_date: Some("2027-07-27".parse::<Date>()?),
            is_paid_registration: false,
            registration_fee: zero.clone(),
            is_paid_reregistration: false,
            reregistration_fee: zero,
            status: "draft".to_owned(),
        })
        .await?;
    }

    let major_defs = [
        (
            "RPL",
            "Rekayasa Perangkat Lunak",
            "Pengembangan aplikasi web, mobile, basis data, dan rekayasa sistem modern.",
            72,
            1,
        ),
        (
            "TKJ",
            "Teknik Komputer & Jaringan",
            "Administrasi server Linux, infrastruktur jaringan fiber optik, dan keamanan siber.",
            72,
            2,
        ),
        (
            "DKV",
            "Desain Komunikasi Visual",
            "Desain grafis, fotografi, videografi, UI/UX, dan produksi media kreatif.",
            36,
            3,
        ),
        (
            "AKL",
            "Akuntansi & Keuangan Lembaga",
            "Akuntansi perusahaan, perpajakan, spreadsheet keuangan, dan administrasi perbankan.",
            36,
            4,
        ),
    ];

    let mut majors_by_code: HashMap<String, Major> = HashMap::new();
    for (code, name, desc, quota, order) in major_defs {
        let major = if let Some(existing) = Major::query().filter(Major::code.eq(code)).first().await? {
            existing
        } else {
            create!(Major {
                code: code.to_owned(),
                name: name.to_owned(),
                description: Some(desc.to_owned()),
                total_quota: quota,
                is_active: true,
                sort_order: order,
            })
            .await?
        };
        majors_by_code.insert(code.to_owned(), major);
    }

    let track_defs = [
        (
            "DOMISILI",
            "Jalur Domisili",
            "Seleksi berdasarkan kedekatan tempat tinggal sesuai Kartu Keluarga dan nilai rapor.",
            2_i16,
            true,
            false,
            1,
        ),
        (
            "PRESTASI",
            "Jalur Prestasi",
            "Seleksi berbasis capaian nilai rapor, prestasi akademik, maupun kejuaraan non-akademik.",
            2_i16,
            true,
            true,
            2,
        ),
        (
            "AFIRMASI",
            "Jalur Afirmasi",
            "Diperuntukkan bagi calon murid dari keluarga kurang mampu (KIP/PKH) dan penyandang disabilitas.",
            2_i16,
            true,
            true,
            3,
        ),
        (
            "MUTASI",
            "Jalur Mutasi",
            "Untuk calon murid yang mengikuti perpindahan tugas orang tua/wali atau anak guru.",
            2_i16,
            true,
            false,
            4,
        ),
    ];

    let mut tracks_by_code: HashMap<String, AdmissionTrack> = HashMap::new();
    for (code, name, desc, max_choices, spillover, free_override, order) in track_defs {
        let track = if let Some(existing) = AdmissionTrack::query()
            .filter(AdmissionTrack::academic_year_id.eq(year.id) & AdmissionTrack::code.eq(code))
            .first()
            .await?
        {
            existing
        } else {
            create!(AdmissionTrack {
                academic_year_id: year.id,
                code: code.to_owned(),
                name: name.to_owned(),
                description: Some(desc.to_owned()),
                max_major_choices: max_choices,
                allow_second_choice_spillover: spillover,
                is_free_override: free_override,
                is_active: true,
                sort_order: order,
            })
            .await?
        };
        tracks_by_code.insert(code.to_owned(), track);
    }

    // Seed matrix quotas for Wave 1 (sum equals major total_quota: 72/72/36/36)
    let quota_matrix: &[(&str, &str, i32)] = &[
        ("DOMISILI", "RPL", 28),
        ("DOMISILI", "TKJ", 28),
        ("DOMISILI", "DKV", 14),
        ("DOMISILI", "AKL", 14),
        ("PRESTASI", "RPL", 24),
        ("PRESTASI", "TKJ", 24),
        ("PRESTASI", "DKV", 12),
        ("PRESTASI", "AKL", 12),
        ("AFIRMASI", "RPL", 14),
        ("AFIRMASI", "TKJ", 14),
        ("AFIRMASI", "DKV", 7),
        ("AFIRMASI", "AKL", 7),
        ("MUTASI", "RPL", 6),
        ("MUTASI", "TKJ", 6),
        ("MUTASI", "DKV", 3),
        ("MUTASI", "AKL", 3),
    ];

    for &(track_code, major_code, quota) in quota_matrix {
        if let (Some(track), Some(major)) = (tracks_by_code.get(track_code), majors_by_code.get(major_code)) {
            let exists = TrackMajorQuota::query()
                .filter(
                    TrackMajorQuota::wave_id.eq(wave1.id)
                        & TrackMajorQuota::track_id.eq(track.id)
                        & TrackMajorQuota::major_id.eq(major.id),
                )
                .exists()
                .await?;

            if !exists {
                create!(TrackMajorQuota {
                    wave_id: wave1.id,
                    track_id: track.id,
                    major_id: major.id,
                    quota,
                })
                .await?;
            }
        }
    }

    // Seed default required documents and scoring components per track
    for (track_code, track) in &tracks_by_code {
        let mut docs = vec![
            (
                "KK",
                "Scan Kartu Keluarga (KK)",
                "Kartu Keluarga asli yang masih berlaku (minimal diterbitkan 1 tahun terakhir).",
                true,
                1,
            ),
            (
                "AKTA",
                "Scan Akta Kelahiran",
                "Akta kelahiran resmi dari Dukcapil.",
                true,
                2,
            ),
            (
                "RAPOR_SKL",
                "Rapor Semester 1–5 / SKL",
                "Scan nilai rapor SMP/MTs semester 1–5 atau Surat Keterangan Lulus.",
                true,
                3,
            ),
            (
                "FOTO",
                "Pas Foto 3×4 Berwarna",
                "Latar merah atau biru, seragam sekolah asal.",
                true,
                4,
            ),
        ];

        match track_code.as_str() {
            "PRESTASI" => docs.push((
                "SERTIFIKAT",
                "Piagam / Sertifikat Prestasi",
                "Sertifikat kejuaraan akademik/non-akademik tingkat kabupaten/provinsi/nasional.",
                true,
                5,
            )),
            "AFIRMASI" => docs.push((
                "KIP_PKH",
                "Kartu KIP / PKH / DTKS",
                "Bukti keikutsertaan program penanganan keluarga tidak mampu dari pemerintah.",
                true,
                5,
            )),
            "MUTASI" => docs.push((
                "SK_MUTASI",
                "Surat Tugas / SK Mutasi Orang Tua",
                "Surat keterangan pindah tugas instansi/perusahaan resmi.",
                true,
                5,
            )),
            _ => {}
        }

        for (code, label, desc, required, order) in docs {
            let exists = TrackDocumentRequirement::query()
                .filter(TrackDocumentRequirement::track_id.eq(track.id) & TrackDocumentRequirement::code.eq(code))
                .exists()
                .await?;

            if !exists {
                create!(TrackDocumentRequirement {
                    track_id: track.id,
                    code: code.to_owned(),
                    label: label.to_owned(),
                    description: Some(desc.to_owned()),
                    is_required: required,
                    allowed_mimes: "pdf,jpg,jpeg,png".to_owned(),
                    max_size_kb: 2048,
                    sort_order: order,
                })
                .await?;
            }
        }

        let scoring_defs: Vec<(&str, &str, &str, &str, i16)> = match track_code.as_str() {
            "PRESTASI" => vec![
                ("RAPOR", "Rata-Rata Nilai Rapor", "committee_input", "50.00", 1),
                ("POIN_PRESTASI", "Skor Piagam Prestasi", "committee_input", "35.00", 2),
                (
                    "WAWANCARA",
                    "Tes Minat & Wawancara Jurusan",
                    "committee_input",
                    "15.00",
                    3,
                ),
            ],
            "DOMISILI" => vec![
                ("SKOR_JARAK", "Skor Kedekatan Domisili", "committee_input", "60.00", 1),
                ("RAPOR", "Rata-Rata Nilai Rapor", "committee_input", "40.00", 2),
            ],
            _ => vec![
                ("RAPOR", "Rata-Rata Nilai Rapor", "committee_input", "60.00", 1),
                ("TES_MINAT", "Tes Kompetensi / Wawancara", "committee_input", "40.00", 2),
            ],
        };

        let min_v: Decimal = "0.00".parse()?;
        let max_v: Decimal = "100.00".parse()?;

        for (code, label, source, weight, priority) in scoring_defs {
            let exists = TrackScoringComponent::query()
                .filter(TrackScoringComponent::track_id.eq(track.id) & TrackScoringComponent::code.eq(code))
                .exists()
                .await?;

            if !exists {
                create!(TrackScoringComponent {
                    track_id: track.id,
                    code: code.to_owned(),
                    label: label.to_owned(),
                    input_source: source.to_owned(),
                    weight_percent: weight.parse::<Decimal>()?,
                    min_value: min_v.clone(),
                    max_value: max_v.clone(),
                    tie_breaker_priority: priority,
                    is_active: true,
                })
                .await?;
            }
        }
    }

    Ok(())
}
