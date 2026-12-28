use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::http::{Request, UploadedFile};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::storage::{self, FileResponse};
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::actions::{documents, form_fields as ff_actions, in_app_notifications, rbac, registration as reg_actions};
use crate::jobs;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, FormField, Invoice, Major, ParentsInfo, Payment, PortalContent,
    Registration, RegistrationDocument, RegistrationMajorChoice, Reregistration, SchoolSetting,
    TrackDocumentRequirement, User, WaveTrack,
};
use crate::support::datetime::{self, RegionalDateTimeConfig};
use crate::support::digits;

#[laravel::input]
#[validate(authenticated)]
pub struct StartRegistrationInput {
    pub wave_id: u64,
    pub track_id: u64,
    #[serde(default)]
    pub major_ids: Vec<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateApplicantProfileInput {
    #[validate(required, max_length(150))]
    pub full_name: String,
    #[validate(max_length(20))]
    pub nisn: Option<String>,
    #[validate(max_length(20))]
    pub nik: Option<String>,
    #[validate(required, max_length(8))]
    pub gender: String,
    #[validate(required, max_length(100))]
    pub birth_place: String,
    pub birth_date: Option<Date>,
    #[validate(max_length(32))]
    pub religion: Option<String>,
    #[validate(required, max_length(32))]
    pub phone_wa: String,
    #[validate(required, max_length(1000))]
    pub address_full: String,
    #[validate(required, max_length(150))]
    pub previous_school_name: String,
    #[validate(max_length(32))]
    pub previous_school_npsn: Option<String>,
    pub graduation_year: Option<i16>,
    #[validate(max_length(150))]
    pub father_name: Option<String>,
    #[validate(max_length(32))]
    pub father_phone: Option<String>,
    #[validate(max_length(100))]
    pub father_job: Option<String>,
    #[validate(max_length(150))]
    pub mother_name: Option<String>,
    #[validate(max_length(32))]
    pub mother_phone: Option<String>,
    #[validate(max_length(100))]
    pub mother_job: Option<String>,
    #[validate(max_length(150))]
    pub guardian_name: Option<String>,
    #[validate(max_length(32))]
    pub guardian_phone: Option<String>,
    pub custom_fields: Option<Value>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadDocumentInput {
    #[validate(required, max_kilobytes(10240))]
    pub file: UploadedFile,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadPaymentProofInput {
    #[validate(required, max_kilobytes(5120))]
    pub proof: UploadedFile,
    #[validate(max_length(120))]
    pub external_reference: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ConfirmReregistrationInput {
    #[validate(max_length(500))]
    pub applicant_note: Option<String>,
}

#[derive(Deserialize)]
pub struct UploadDocumentParams {
    requirement_id: u64,
}

#[derive(Serialize)]
struct TrackWithDocs {
    id: u64,
    academic_year_id: u64,
    code: String,
    name: String,
    description: Option<String>,
    max_major_choices: i16,
    allow_second_choice_spillover: bool,
    is_free_override: bool,
    wave_ids: Vec<u64>,
    documents: Vec<TrackDocumentRequirement>,
}

pub async fn index(Authenticated(user): Authenticated<User>, request: Request) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;

    let active_year = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first()
        .await?;

    let open_waves = if let Some(ref year) = active_year {
        AdmissionWave::query()
            .filter(AdmissionWave::academic_year_id.eq(year.id) & AdmissionWave::status.eq("open"))
            .order_by(AdmissionWave::registration_start_date.asc())
            .get()
            .await?
    } else {
        Vec::new()
    };

    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .order_by(Major::id.asc())
        .get()
        .await?;

    let tracks = if let Some(ref year) = active_year {
        AdmissionTrack::query()
            .filter(AdmissionTrack::academic_year_id.eq(year.id) & AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .get()
            .await?
    } else {
        Vec::new()
    };

    let track_ids: Vec<u64> = tracks.iter().map(|t| t.id).collect();
    let mut docs_map: HashMap<u64, Vec<TrackDocumentRequirement>> = HashMap::new();
    let mut wave_links_map: HashMap<u64, Vec<u64>> = HashMap::new();
    if !track_ids.is_empty() {
        let (docs, links) = tokio::try_join!(
            TrackDocumentRequirement::query()
                .filter(TrackDocumentRequirement::track_id.is_in(&track_ids))
                .order_by(TrackDocumentRequirement::sort_order.asc())
                .get(),
            WaveTrack::wave_ids_by_track(&track_ids),
        )?;
        for doc in docs {
            docs_map.entry(doc.track_id).or_default().push(doc);
        }
        wave_links_map = links;
    }

    let track_items: Vec<TrackWithDocs> = tracks
        .iter()
        .map(|t| TrackWithDocs {
            id: t.id,
            academic_year_id: t.academic_year_id,
            code: t.code.clone(),
            name: t.name.clone(),
            description: t.description.clone(),
            max_major_choices: t.max_major_choices,
            allow_second_choice_spillover: t.allow_second_choice_spillover,
            is_free_override: t.is_free_override,
            wave_ids: wave_links_map.remove(&t.id).unwrap_or_default(),
            documents: docs_map.remove(&t.id).unwrap_or_default(),
        })
        .collect();

    let registration = Registration::query()
        .filter(Registration::user_id.eq(user.id))
        .order_by(Registration::id.desc())
        .first()
        .await?;

    let (choices, documents, invoice, payments, requires_payment, reregistration, accepted_major) =
        if let Some(ref reg) = registration {
            let choices = RegistrationMajorChoice::query()
                .filter(RegistrationMajorChoice::registration_id.eq(reg.id))
                .order_by(RegistrationMajorChoice::priority.asc())
                .get()
                .await?;

            let documents = RegistrationDocument::query()
                .filter(RegistrationDocument::registration_id.eq(reg.id))
                .order_by(RegistrationDocument::id.asc())
                .get()
                .await?;

            let wave = AdmissionWave::find(reg.wave_id).await?;
            let track = AdmissionTrack::find(reg.track_id).await?;
            let needs_pay = match (wave.as_ref(), track.as_ref()) {
                (Some(w), Some(t)) => reg_actions::requires_registration_payment(&school, w, t),
                _ => false,
            };

            let invoice = if needs_pay {
                Invoice::query()
                    .filter(Invoice::registration_id.eq(reg.id) & Invoice::purpose.eq("registration_fee"))
                    .order_by(Invoice::id.desc())
                    .first()
                    .await?
            } else {
                None
            };

            let payments = if let Some(ref inv) = invoice {
                Payment::query()
                    .filter(Payment::invoice_id.eq(inv.id))
                    .order_by(Payment::id.desc())
                    .get()
                    .await?
            } else {
                Vec::new()
            };

            let rereg = Reregistration::query()
                .filter(Reregistration::registration_id.eq(reg.id))
                .first()
                .await?;

            let accepted_major = if let Some(mid) = rereg.as_ref().and_then(|rr| rr.accepted_major_id) {
                Major::find(mid).await?
            } else {
                None
            };

            (choices, documents, invoice, payments, needs_pay, rereg, accepted_major)
        } else {
            (Vec::new(), Vec::new(), None, Vec::new(), false, None, None)
        };

    let origin = crate::actions::seo::resolve_request_origin(&request);
    let qr_svg = registration.as_ref().map(|reg| {
        let url = documents::qr_verification_url_with_base(&reg.qr_token, Some(&origin));
        documents::render_qr_svg(&url, 150)
    });

    let form_fields = FormField::ensure_defaults().await?;
    let form_config = school.effective_form_config().public_sanitized();
    let portal_content = PortalContent::current().await?;
    let chrome = portal_content.chrome_view(&school);

    Ok(inertia::render(
        "Applicant/Portal",
        props! {
            schoolDetail => school.public_detail(),
            activeYear => active_year,
            openWaves => open_waves,
            majors => majors,
            tracks => track_items,
            registration => registration,
            majorChoices => choices,
            uploadedDocuments => documents,
            invoice => invoice,
            payments => payments,
            requiresPayment => requires_payment,
            reregistration => reregistration,
            acceptedMajor => accepted_major,
            qrSvg => qr_svg,
            formFields => form_fields,
            formConfig => form_config,
            announcementEnabled => portal_content.announcement_feature_enabled,
            helpdeskWhatsapp => chrome.helpdesk_whatsapp.or(chrome.topbar_whatsapp),
        },
    ))
}

pub async fn start(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<StartRegistrationInput>,
) -> laravel::Result<Redirect> {
    let school = SchoolSetting::current().await?;
    let admission_cfg = school.effective_admission_config();

    let wave = AdmissionWave::find_or_fail(form.wave_id).await?;
    if wave.status != "open" {
        invalid!(wave_id => "Gelombang pendaftaran yang dipilih sedang tidak dibuka.");
    }

    let track = AdmissionTrack::find_or_fail(form.track_id).await?;
    if !track.is_active || track.academic_year_id != wave.academic_year_id {
        invalid!(track_id => "Jalur pendaftaran tidak valid untuk gelombang ini.");
    }
    if !WaveTrack::is_track_allowed_for_wave(wave.id, track.id).await? {
        invalid!(track_id => "Jalur pendaftaran ini tidak dibuka pada gelombang yang dipilih.");
    }

    let unique_majors = match reg_actions::resolve_flexible_major_ids(
        &form.major_ids,
        track.max_major_choices,
        admission_cfg.major_selection_enabled,
    )
    .await?
    {
        Ok(list) => list,
        Err(msg) => invalid!(major_ids => msg),
    };

    let existing_in_wave = Registration::query()
        .filter(Registration::user_id.eq(user.id) & Registration::wave_id.eq(wave.id))
        .first()
        .await?;

    let existing = if existing_in_wave.is_some() {
        existing_in_wave
    } else {
        // Reuse the auto-created draft from /daftar if the student picks a different open wave
        Registration::query()
            .filter(Registration::user_id.eq(user.id) & Registration::status.eq("draft"))
            .order_by(Registration::id.desc())
            .first()
            .await?
    };

    let registration = if let Some(mut reg) = existing {
        if reg.status != "draft" {
            invalid!(wave_id => "Pendaftaran sudah dikirim dan tidak dapat mengubah gelombang/jalur.");
        }
        update!(reg {
            wave_id: wave.id,
            track_id: track.id,
        })
        .await?;
        reg
    } else {
        create!(Registration {
            qr_token: reg_actions::generate_qr_token(),
            user_id: user.id,
            wave_id: wave.id,
            track_id: track.id,
            status: "draft".to_owned(),
            full_name: user.name.clone(),
            nisn: user.nisn.clone(),
            birth_date: user.birth_date,
            phone_wa: user.phone.clone(),
            previous_school_name: user.previous_school_name.clone(),
        })
        .await?
    };

    reg_actions::sync_major_choices(registration.id, &unique_majors).await?;

    inertia::flash("toast", "Pilihan gelombang, jalur, dan jurusan berhasil disimpan.")?;

    Ok(redirect!(index))
}

pub async fn update_profile(
    Authenticated(user): Authenticated<User>,
    mut registration: Registration,
    Valid(form): Valid<UpdateApplicantProfileInput>,
) -> laravel::Result<Redirect> {
    if registration.user_id != user.id {
        laravel::abort!(404);
    }

    if registration.status != "draft" && registration.status != "revision_required" {
        invalid!(full_name => "Biodata sudah dikunci karena pendaftaran telah dikirim.");
    }

    let form_fields = FormField::ensure_defaults().await?;
    let nisn_required = reg_actions::is_nisn_required(&form_fields);

    let clean_nisn = match digits::validate_optional_digits(form.nisn.as_deref(), "NISN", 10, 10) {
        Ok(Some(v)) => Some(v),
        Ok(None) if nisn_required => invalid!(nisn => "Kolom NISN wajib diisi (10 digit angka)."),
        Ok(None) => None,
        Err(msg) => invalid!(nisn => msg),
    };
    let clean_nik = match digits::validate_optional_digits(form.nik.as_deref(), "NIK", 16, 16) {
        Ok(v) => v,
        Err(msg) => invalid!(nik => msg),
    };
    let clean_phone_wa = match digits::normalize_wa_phone(&form.phone_wa, "Nomor WhatsApp") {
        Ok(v) => v,
        Err(msg) => invalid!(phone_wa => msg),
    };
    let clean_npsn =
        match digits::validate_optional_digits(form.previous_school_npsn.as_deref(), "NPSN Sekolah Asal", 8, 8) {
            Ok(v) => v,
            Err(msg) => invalid!(previous_school_npsn => msg),
        };
    if let Some(yr) = form.graduation_year
        && !(1990..=2100).contains(&yr)
    {
        invalid!(graduation_year => "Tahun lulus harus berupa 4 digit tahun yang valid.");
    }
    let clean_father_phone = match digits::normalize_optional_wa_phone(form.father_phone.as_deref(), "Nomor HP Ayah") {
        Ok(v) => v,
        Err(msg) => invalid!(father_phone => msg),
    };
    let clean_mother_phone = match digits::normalize_optional_wa_phone(form.mother_phone.as_deref(), "Nomor HP Ibu") {
        Ok(v) => v,
        Err(msg) => invalid!(mother_phone => msg),
    };
    let clean_guardian_phone =
        match digits::normalize_optional_wa_phone(form.guardian_phone.as_deref(), "Nomor HP Wali") {
            Ok(v) => v,
            Err(msg) => invalid!(guardian_phone => msg),
        };

    let grad_year_str = form.graduation_year.map(|y| y.to_string());
    let mut sys_vals: HashMap<&str, Option<&str>> = HashMap::new();
    sys_vals.insert("nisn", clean_nisn.as_deref());
    sys_vals.insert("nik", clean_nik.as_deref());
    sys_vals.insert("religion", form.religion.as_deref());
    sys_vals.insert("previous_school_npsn", clean_npsn.as_deref());
    sys_vals.insert("graduation_year", grad_year_str.as_deref());
    sys_vals.insert("father_name", form.father_name.as_deref());
    sys_vals.insert("father_phone", clean_father_phone.as_deref());
    sys_vals.insert("father_job", form.father_job.as_deref());
    sys_vals.insert("mother_name", form.mother_name.as_deref());
    sys_vals.insert("mother_phone", clean_mother_phone.as_deref());
    sys_vals.insert("mother_job", form.mother_job.as_deref());
    sys_vals.insert("guardian_name", form.guardian_name.as_deref());
    sys_vals.insert("guardian_phone", clean_guardian_phone.as_deref());

    if let Err((_key, msg)) = ff_actions::validate_required_system_fields(&form_fields, &sys_vals) {
        invalid!(full_name => msg);
    }

    let clean_custom_fields = match ff_actions::validate_custom_fields(&form_fields, form.custom_fields.as_ref()) {
        Ok(val) => val,
        Err((_key, msg)) => invalid!(custom_fields => msg),
    };

    // Duplicate protection strictly on unique student identifiers (NISN & NIK) — NEVER on student name
    let current_wave = AdmissionWave::find(registration.wave_id).await?;
    let year_wave_ids: Vec<u64> = if let Some(ref w) = current_wave {
        AdmissionWave::query()
            .filter(AdmissionWave::academic_year_id.eq(w.academic_year_id))
            .get()
            .await?
            .into_iter()
            .map(|row| row.id)
            .collect()
    } else {
        vec![registration.wave_id]
    };

    if let Some(ref nisn_val) = clean_nisn {
        let nisn_user_taken = User::query()
            .filter(User::nisn.eq(nisn_val) & User::id.ne(user.id))
            .exists()
            .await?;
        let nisn_reg_taken = if !nisn_user_taken && !year_wave_ids.is_empty() {
            Registration::query()
                .filter(
                    Registration::nisn.eq(nisn_val)
                        & Registration::id.ne(registration.id)
                        & Registration::wave_id.is_in(&year_wave_ids)
                        & Registration::status.ne("rejected"),
                )
                .exists()
                .await?
        } else {
            false
        };
        if nisn_user_taken || nisn_reg_taken {
            let _ = inertia::flash(
                "portal_duplicate_help",
                json!({
                    "field": "nisn",
                    "value": nisn_val,
                    "message": "NISN ini sudah tercatat pada pendaftaran sebelumnya dan aman tersimpan. Anda tidak perlu mengisi dari awal — keluar lalu masuk ke akun lama (bisa pakai Kode WA / Lupa Sandi) atau hubungi panitia.",
                }),
            );
            invalid!(nisn => "NISN ini sudah tercatat pada pendaftaran lain. Silakan masuk ke akun sebelumnya atau hubungi panitia SPMB.");
        }
    }

    if let Some(ref nik_val) = clean_nik
        && !year_wave_ids.is_empty()
    {
        let nik_reg_taken = Registration::query()
            .filter(
                Registration::nik.eq(nik_val)
                    & Registration::id.ne(registration.id)
                    & Registration::wave_id.is_in(&year_wave_ids)
                    & Registration::status.ne("rejected"),
            )
            .exists()
            .await?;
        if nik_reg_taken {
            let _ = inertia::flash(
                "portal_duplicate_help",
                json!({
                    "field": "nik",
                    "value": nik_val,
                    "message": "NIK ini sudah tercatat pada pendaftaran sebelumnya di tahun ajaran ini. Jika Anda merasa lupa sandi atau data belum lengkap, silakan masuk ke akun lama atau minta bantuan panitia.",
                }),
            );
            invalid!(nik => "NIK ini sudah tercatat pada pendaftaran lain di tahun ajaran ini. Silakan masuk ke akun sebelumnya atau hubungi panitia.");
        }
    }

    let gender = match form.gender.as_str() {
        "P" => "P",
        _ => "L",
    }
    .to_owned();

    let parents = ParentsInfo {
        father_name: form.father_name,
        father_phone: clean_father_phone,
        father_job: form.father_job,
        mother_name: form.mother_name,
        mother_phone: clean_mother_phone,
        mother_job: form.mother_job,
        guardian_name: form.guardian_name,
        guardian_phone: clean_guardian_phone,
    };

    let clean_prev_school = form.previous_school_name.trim().to_owned();
    update!(registration {
        full_name: form.full_name.trim().to_owned(),
        nisn: clean_nisn.clone(),
        nik: clean_nik,
        gender: Some(gender),
        birth_place: Some(form.birth_place.trim().to_owned()),
        birth_date: form.birth_date,
        religion: form.religion,
        phone_wa: Some(clean_phone_wa),
        address_full: Some(form.address_full.trim().to_owned()),
        previous_school_name: Some(clean_prev_school.clone()),
        previous_school_npsn: clean_npsn,
        graduation_year: form.graduation_year,
        parents_json: Some(parents),
        custom_fields_json: Some(clean_custom_fields),
    })
    .await?;

    // Sync NISN, Tanggal Lahir & Asal Sekolah onto the applicant's User profile so login via NISN works seamlessly
    if let Some(mut account) = User::find(user.id).await? {
        let next_nisn = if let Some(ref nisn_val) = clean_nisn {
            let nisn_conflict = User::query()
                .filter(User::nisn.eq(nisn_val) & User::id.ne(account.id))
                .exists()
                .await?;
            if nisn_conflict {
                account.nisn.clone()
            } else {
                Some(nisn_val.clone())
            }
        } else {
            account.nisn.clone()
        };
        let next_birth_date = form.birth_date.or(account.birth_date);
        let _ = update!(account {
            nisn: next_nisn,
            birth_date: next_birth_date,
            previous_school_name: Some(clean_prev_school),
        })
        .await;
    }

    inertia::flash("toast", "Biodata siswa dan data orang tua/wali berhasil disimpan.")?;

    Ok(redirect!(index))
}

pub async fn upload_document(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    Params(params): Params<UploadDocumentParams>,
    Valid(form): Valid<UploadDocumentInput>,
) -> laravel::Result<Redirect> {
    if registration.user_id != user.id {
        laravel::abort!(404);
    }

    if registration.status != "draft"
        && registration.status != "revision_required"
        && registration.status != "pending_payment"
    {
        invalid!(file => "Berkas tidak dapat diubah pada status pendaftaran saat ini.");
    }

    let requirement = TrackDocumentRequirement::find_or_fail(params.requirement_id).await?;
    if requirement.track_id != registration.track_id {
        laravel::abort!(404);
    }

    let max_bytes = (requirement.max_size_kb.max(100) as u64) * 1024;
    if form.file.size() > max_bytes {
        invalid!(file => "Ukuran file melebihi batas maksimum syarat berkas.");
    }

    let allowed: Vec<String> = requirement
        .allowed_mimes
        .split(',')
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect();

    let detected_ext = form.file.extension().map(|s| s.to_lowercase()).unwrap_or_default();

    if !allowed.is_empty() && !allowed.iter().any(|ext| ext == &detected_ext) {
        invalid!(file => "Format berkas tidak sesuai syarat (periksa ekstensi PDF/JPG/PNG yang diizinkan).");
    }

    let folder = format!("registrations/{}", registration.id);
    let stored_path = form.file.store(&folder).disk("local").await?;
    let client_name = form.file.client_name().trim();
    let original_name = if client_name.is_empty() {
        format!("{}.{}", requirement.code, detected_ext)
    } else {
        client_name.to_owned()
    };
    let mime = form
        .file
        .content_type()
        .unwrap_or("application/octet-stream")
        .to_owned();
    let size_bytes = form.file.size() as i64;

    if let Some(mut existing) = RegistrationDocument::query()
        .filter(
            RegistrationDocument::registration_id.eq(registration.id)
                & RegistrationDocument::requirement_id.eq(requirement.id),
        )
        .first()
        .await?
    {
        let old_path = existing.file_path.clone();
        update!(existing {
            file_path: stored_path,
            original_filename: original_name,
            mime_type: mime,
            file_size_bytes: size_bytes,
            status: "pending".to_owned(),
            reviewer_note: None,
            reviewed_by: None,
            reviewed_at: None,
        })
        .await?;
        let _ = storage::disk("local")?.delete(&old_path).await;
    } else {
        create!(RegistrationDocument {
            registration_id: registration.id,
            requirement_id: requirement.id,
            file_path: stored_path,
            original_filename: original_name,
            mime_type: mime,
            file_size_bytes: size_bytes,
            status: "pending".to_owned(),
        })
        .await?;
    }

    inertia::flash("toast", format!("Berkas '{}' berhasil diunggah.", requirement.label))?;

    Ok(redirect!(index))
}

pub async fn download_document(
    Authenticated(user): Authenticated<User>,
    registration_document: RegistrationDocument,
) -> laravel::Result<FileResponse> {
    let registration = Registration::find_or_fail(registration_document.registration_id).await?;
    if registration.user_id != user.id {
        laravel::abort!(404);
    }

    let disk = storage::disk("local")?;
    Ok(disk
        .download(&registration_document.file_path)?
        .name(&registration_document.original_filename))
}

pub async fn upload_payment_proof(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    Valid(form): Valid<UploadPaymentProofInput>,
) -> laravel::Result<Redirect> {
    if registration.user_id != user.id {
        laravel::abort!(404);
    }

    let school = SchoolSetting::current().await?;
    let wave = AdmissionWave::find_or_fail(registration.wave_id).await?;
    let track = AdmissionTrack::find_or_fail(registration.track_id).await?;

    if !reg_actions::requires_registration_payment(&school, &wave, &track) {
        invalid!(proof => "Gelombang / jalur ini GRATIS (Rp 0) dan tidak memerlukan bukti pembayaran.");
    }

    let mut invoice = reg_actions::ensure_registration_invoice(&registration, &wave).await?;
    let folder = format!("payments/{}", registration.id);
    let stored_path = form.proof.store(&folder).disk("local").await?;

    create!(Payment {
        invoice_id: invoice.id,
        provider: "manual".to_owned(),
        external_reference: form.external_reference,
        amount_paid: invoice.amount.clone(),
        proof_file_path: Some(stored_path),
    })
    .await?;

    update!(invoice {
        status: "waiting_verification".to_owned(),
    })
    .await?;

    let _ = in_app_notifications::notify_admins(in_app_notifications::AdminNotificationInput {
        permission_key: Some("payments.view"),
        major_ids: &[],
        exclude_user_id: None,
        category: "payment_uploaded",
        severity: "warning",
        title: format!("Bukti Bayar Masuk: {}", registration.full_name),
        body: format!(
            "Calon murid mengunggah bukti pembayaran untuk tagihan {}. Silakan tinjau di menu Pembayaran.",
            invoice.invoice_number
        ),
        action_url: Some("/admin/payments".to_owned()),
        entity_type: Some("Payment"),
        entity_id: Some(invoice.id),
    })
    .await;

    inertia::flash(
        "toast",
        "Bukti pembayaran berhasil diunggah dan menunggu verifikasi panitia keuangan.",
    )?;

    Ok(redirect!(index))
}

pub async fn submit(
    Authenticated(user): Authenticated<User>,
    mut registration: Registration,
    request: Request,
) -> laravel::Result<Redirect> {
    if registration.user_id != user.id {
        laravel::abort!(404);
    }

    if registration.status != "draft"
        && registration.status != "revision_required"
        && registration.status != "pending_payment"
    {
        invalid!(status => "Pendaftaran sudah dikirim sebelumnya.");
    }

    let school = SchoolSetting::current().await?;
    let admission_cfg = school.effective_admission_config();
    let form_fields = FormField::ensure_defaults().await?;
    let nisn_required = reg_actions::is_nisn_required(&form_fields);

    if (nisn_required && registration.nisn.as_deref().unwrap_or("").trim().is_empty())
        || registration.phone_wa.as_deref().unwrap_or("").trim().is_empty()
        || registration
            .previous_school_name
            .as_deref()
            .unwrap_or("")
            .trim()
            .is_empty()
    {
        if nisn_required {
            invalid!(full_name => "Lengkapi Biodata Siswa (NISN, WhatsApp, Asal Sekolah) terlebih dahulu sebelum mengirim.");
        }
        invalid!(full_name => "Lengkapi Biodata Siswa (WhatsApp dan Asal Sekolah) terlebih dahulu sebelum mengirim.");
    }

    let choice_count = RegistrationMajorChoice::query()
        .filter(RegistrationMajorChoice::registration_id.eq(registration.id))
        .count()
        .await?;
    if choice_count == 0 && admission_cfg.major_selection_enabled {
        let active_majors = Major::query()
            .filter(Major::is_active.eq(true))
            .order_by(Major::sort_order.asc())
            .order_by(Major::id.asc())
            .limit(2)
            .get()
            .await?;
        if active_majors.len() == 1 {
            reg_actions::sync_major_choices(registration.id, &[active_majors[0].id]).await?;
        } else if active_majors.len() > 1 {
            invalid!(major_ids => "Pilih minimal 1 jurusan sebelum mengirim pendaftaran.");
        }
    }

    let required_docs = TrackDocumentRequirement::query()
        .filter(
            TrackDocumentRequirement::track_id.eq(registration.track_id)
                & TrackDocumentRequirement::is_required.eq(true),
        )
        .get()
        .await?;

    let uploaded_docs = RegistrationDocument::query()
        .filter(RegistrationDocument::registration_id.eq(registration.id))
        .get()
        .await?;

    let uploaded_by_req: HashMap<u64, &RegistrationDocument> =
        uploaded_docs.iter().map(|d| (d.requirement_id, d)).collect();

    for req in &required_docs {
        match uploaded_by_req.get(&req.id) {
            None => {
                invalid!(documents => "Masih ada berkas wajib yang belum diunggah.");
            }
            Some(doc) if doc.status == "revision_required" || doc.status == "rejected" => {
                invalid!(documents => "Unggah ulang berkas yang diminta revisi sebelum mengirim kembali.");
            }
            _ => {}
        }
    }

    let wave = AdmissionWave::find_or_fail(registration.wave_id).await?;
    let track = AdmissionTrack::find_or_fail(registration.track_id).await?;
    let year = AcademicYear::find_or_fail(wave.academic_year_id).await?;

    let reg_number = registration
        .registration_number
        .clone()
        .unwrap_or_else(|| reg_actions::generate_registration_number(&year.name, registration.id));

    let needs_payment = reg_actions::requires_registration_payment(&school, &wave, &track);
    let was_revision = registration.status == "revision_required";

    let payment_settled = if needs_payment {
        let invoice = reg_actions::ensure_registration_invoice(&registration, &wave).await?;
        invoice.status == "paid"
    } else {
        true
    };

    // Determine whether Auto-Accept applies cleanly (respects optional strict_quota_enforcement)
    let mut auto_accept_major_id: Option<u64> = None;
    let mut auto_accept_blocked_by_quota = false;
    let should_auto_accept = if payment_settled && admission_cfg.is_auto_accept() {
        let target_mid =
            reg_actions::resolve_accepted_major_id(None, registration.id, admission_cfg.major_selection_enabled)
                .await?;
        auto_accept_major_id = target_mid;
        if admission_cfg.strict_quota_enforcement
            && let Some(mid) = target_mid
            && let Some(major) = Major::find(mid).await?
            && major.total_quota > 0
        {
            let counts = crate::http::handlers::admin::accepted::accepted_counts_by_major(wave.id).await?;
            let used = counts.get(&mid).copied().unwrap_or(0);
            if used >= major.total_quota as u64 {
                auto_accept_blocked_by_quota = true;
                false
            } else {
                true
            }
        } else {
            true
        }
    } else {
        false
    };

    let (next_status, flash_msg) = if !payment_settled {
        (
            "pending_payment".to_owned(),
            "Nomor pendaftaran diterbitkan. Silakan selesaikan pembayaran dan unggah bukti transfer.",
        )
    } else if should_auto_accept {
        (
            "accepted".to_owned(),
            if admission_cfg.reregistration_module_enabled {
                "Selamat! Pendaftaran berhasil dikirim dan Anda langsung dinyatakan DITERIMA. Silakan lakukan konfirmasi Daftar Ulang."
            } else {
                "Selamat! Pendaftaran berhasil dikirim dan Anda langsung dinyatakan DITERIMA. Surat Keterangan Lulus siap diunduh."
            },
        )
    } else if auto_accept_blocked_by_quota {
        (
            "submitted".to_owned(),
            "Pendaftaran berhasil dikirim. Kuota jurusan pilihan saat ini penuh sehingga formulir masuk antrean peninjauan panitia.",
        )
    } else if needs_payment {
        (
            "submitted".to_owned(),
            "Pendaftaran berhasil dikirim dan masuk antrean verifikasi panitia.",
        )
    } else {
        (
            "submitted".to_owned(),
            "Pendaftaran berhasil dikirim (GRATIS Rp 0)! Berkas Anda masuk antrean pemeriksaan panitia.",
        )
    };

    update!(registration {
        registration_number: Some(reg_number.clone()),
        status: next_status.clone(),
        submitted_at: Some(laravel::now()),
        revision_note: None,
    })
    .await?;

    if should_auto_accept {
        let summary = format!(
            "Pendaftar {} diterima otomatis saat mengirim formulir {}",
            registration.full_name, reg_number
        );
        let (updated_reg, _) = reg_actions::finalize_acceptance(
            &school,
            &wave,
            registration,
            reg_actions::AcceptRegistrationOptions {
                actor_user_id: Some(user.id),
                accepted_major_id: auto_accept_major_id,
                admin_note: Some("Diterima otomatis sesuai alur penerimaan sekolah".to_owned()),
                allow_over_quota: !admission_cfg.strict_quota_enforcement,
                ip_address: Some(request.ip().to_string()),
                audit_action: "registration.auto_accept",
                audit_summary: summary,
                send_whatsapp: true,
            },
        )
        .await?;
        registration = updated_reg;
    } else {
        let _ = rbac::record_audit(
            Some(user.id),
            "registration.submit",
            "Registration",
            Some(registration.id.to_string()),
            format!(
                "Pendaftar {} mengirim formulir {} (status: {})",
                registration.full_name, reg_number, next_status
            ),
            None,
            None,
            Some(request.ip().to_string()),
        )
        .await;

        if let Some(ref phone) = registration.phone_wa {
            let _ = jobs::queue_template_if_enabled(
                "registration_submitted",
                phone,
                &registration.full_name,
                Some(registration.id),
                &[
                    ("name", &registration.full_name),
                    ("school_name", &school.school_name),
                    ("registration_number", &reg_number),
                ],
                "Halo {{name}}, formulir SPMB Anda di {{school_name}} diterima dengan nomor {{registration_number}}.",
            )
            .await;
        }
    }

    let major_ids = in_app_notifications::registration_major_ids(registration.id)
        .await
        .unwrap_or_default();
    let _ = in_app_notifications::notify_admins(in_app_notifications::AdminNotificationInput {
        permission_key: Some("registrations.view"),
        major_ids: &major_ids,
        exclude_user_id: None,
        category: if should_auto_accept {
            "applicant_auto_accepted"
        } else if was_revision {
            "applicant_resubmitted"
        } else {
            "applicant_submitted"
        },
        severity: if should_auto_accept {
            "success"
        } else if was_revision {
            "warning"
        } else {
            "info"
        },
        title: if should_auto_accept {
            format!("Pendaftar Baru Diterima Otomatis: {}", registration.full_name)
        } else if was_revision {
            format!("Revisi Dikirim: {}", registration.full_name)
        } else {
            format!("Formulir Masuk: {}", registration.full_name)
        },
        body: if should_auto_accept {
            format!(
                "Nomor {reg_number} (Jalur {}) otomatis tercatat di Murid Diterima.",
                track.name
            )
        } else {
            format!("Nomor {reg_number} (Jalur {}) siap diperiksa.", track.name)
        },
        action_url: Some(if should_auto_accept {
            "/admin/accepted".to_owned()
        } else {
            format!("/admin/registrations/{}", registration.id)
        }),
        entity_type: Some("Registration"),
        entity_id: Some(registration.id),
    })
    .await;

    let notify_cfg = school.effective_new_applicant_wa_config();
    if school.openwa_enabled && notify_cfg.enabled && notify_cfg.notify_on_submit {
        let primary_major_name = if let Some(choice) = RegistrationMajorChoice::query()
            .filter(RegistrationMajorChoice::registration_id.eq(registration.id))
            .order_by(RegistrationMajorChoice::priority.asc())
            .first()
            .await?
        {
            Major::find(choice.major_id).await?.map(|m| m.name)
        } else {
            None
        };
        let status_label = if should_auto_accept {
            "Diterima Otomatis"
        } else if next_status == "pending_payment" {
            "Menunggu Pembayaran"
        } else {
            "Antre Verifikasi"
        };
        let _ = jobs::notify_committee_new_applicant(
            &school,
            jobs::NewApplicantAlertPayload {
                event_kind: "submit",
                registration_id: Some(registration.id),
                full_name: &registration.full_name,
                previous_school: registration.previous_school_name.as_deref(),
                phone_wa: registration.phone_wa.as_deref(),
                registration_number: Some(&reg_number),
                track_name: Some(&track.name),
                major_name: primary_major_name.as_deref(),
                status_label,
            },
        )
        .await;
    }

    inertia::flash("toast", flash_msg)?;

    Ok(redirect!(index))
}

pub async fn download_card_pdf(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    request: Request,
) -> laravel::Result<Response> {
    if registration.user_id != user.id {
        laravel::abort!(404);
    }

    let origin = crate::actions::seo::resolve_request_origin(&request);
    render_card_pdf_response(&registration, Some(&origin)).await
}

pub(crate) async fn render_card_pdf_response(
    registration: &Registration,
    qr_base_url: Option<&str>,
) -> laravel::Result<Response> {
    let school = SchoolSetting::current().await?;
    let wave = AdmissionWave::find_or_fail(registration.wave_id).await?;
    let year = AcademicYear::find_or_fail(wave.academic_year_id).await?;
    let track = AdmissionTrack::find_or_fail(registration.track_id).await?;

    let choices_raw = RegistrationMajorChoice::query()
        .filter(RegistrationMajorChoice::registration_id.eq(registration.id))
        .order_by(RegistrationMajorChoice::priority.asc())
        .get()
        .await?;
    let mut major_choices = Vec::new();
    for ch in choices_raw {
        if let Some(m) = Major::find(ch.major_id).await? {
            major_choices.push(format!("#{} {} ({})", ch.priority, m.code, m.name));
        }
    }

    let reg_number = registration
        .registration_number
        .clone()
        .unwrap_or_else(|| format!("DRAFT-{}", registration.id));

    let dt_cfg = RegionalDateTimeConfig::from_school(&school);
    let school_logo_jpeg = load_school_logo_pdf_jpeg(&school).await;

    let pdf_data = documents::RegistrationCardPdfData {
        school_name: school.school_name,
        school_level: school.school_level,
        school_npsn: school.npsn.unwrap_or_else(|| "-".to_owned()),
        school_address: school.address.unwrap_or_else(|| "-".to_owned()),
        school_logo_jpeg,
        academic_year: year.name,
        registration_number: reg_number.clone(),
        full_name: registration.full_name.clone(),
        nisn: registration.nisn.clone().unwrap_or_else(|| "-".to_owned()),
        birth_info: format!(
            "{}, {}",
            registration.birth_place.as_deref().unwrap_or("-"),
            registration
                .birth_date
                .map(|d| datetime::format_date_long(d, &dt_cfg))
                .unwrap_or_else(|| "-".to_owned())
        ),
        gender: match registration.gender.as_deref() {
            Some("P") => "Perempuan".to_owned(),
            _ => "Laki-laki".to_owned(),
        },
        phone_wa: registration.phone_wa.clone().unwrap_or_else(|| "-".to_owned()),
        previous_school: registration
            .previous_school_name
            .clone()
            .unwrap_or_else(|| "-".to_owned()),
        wave_name: wave.name,
        track_name: track.name,
        major_choices,
        status_label: registration.status.to_uppercase(),
        qr_token: registration.qr_token.clone(),
        qr_base_url: qr_base_url.map(str::to_owned),
        generated_at: datetime::format_now(&dt_cfg),
    };

    let bytes = documents::generate_registration_card_pdf(&pdf_data);
    let disposition = format!("inline; filename=\"kartu-spmb-{reg_number}.pdf\"");

    Ok(bytes.with_headers([
        ("content-type", "application/pdf"),
        ("content-disposition", disposition.as_str()),
        ("cache-control", "no-store"),
    ]))
}

pub async fn download_skl_pdf(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    request: Request,
) -> laravel::Result<Response> {
    if registration.user_id != user.id {
        laravel::abort!(404);
    }

    let origin = crate::actions::seo::resolve_request_origin(&request);
    render_skl_pdf_response(&registration, Some(&origin)).await
}

pub(crate) async fn render_skl_pdf_response(
    registration: &Registration,
    qr_base_url: Option<&str>,
) -> laravel::Result<Response> {
    if registration.status != "accepted" && registration.status != "reregistered" {
        laravel::abort!(404);
    }

    let rereg = Reregistration::query()
        .filter(Reregistration::registration_id.eq(registration.id))
        .first()
        .await?;
    let major = if let Some(mid) = rereg.as_ref().and_then(|rr| rr.accepted_major_id) {
        Major::find(mid).await?
    } else if let Some(choice) = RegistrationMajorChoice::query()
        .filter(RegistrationMajorChoice::registration_id.eq(registration.id))
        .order_by(RegistrationMajorChoice::priority.asc())
        .first()
        .await?
    {
        Major::find(choice.major_id).await?
    } else {
        None
    };
    let school = SchoolSetting::current().await?;
    let admission_cfg = school.effective_admission_config();
    let wave = AdmissionWave::find_or_fail(registration.wave_id).await?;
    let year = AcademicYear::find_or_fail(wave.academic_year_id).await?;
    let track = AdmissionTrack::find_or_fail(registration.track_id).await?;

    let reg_number = registration
        .registration_number
        .clone()
        .unwrap_or_else(|| format!("REG-{}", registration.id));

    let dt_cfg = RegionalDateTimeConfig::from_school(&school);
    let school_logo_jpeg = load_school_logo_pdf_jpeg(&school).await;

    let pdf_data = documents::AcceptanceLetterPdfData {
        school_name: school.school_name,
        school_level: school.school_level,
        school_npsn: school.npsn.unwrap_or_else(|| "-".to_owned()),
        school_logo_jpeg,
        academic_year: year.name,
        registration_number: reg_number.clone(),
        full_name: registration.full_name.clone(),
        nisn: registration.nisn.clone().unwrap_or_else(|| "-".to_owned()),
        previous_school: registration
            .previous_school_name
            .clone()
            .unwrap_or_else(|| "-".to_owned()),
        wave_name: wave.name,
        track_name: track.name,
        accepted_major: major
            .map(|m| format!("{} ({})", m.name, m.code))
            .unwrap_or_else(|| "-".to_owned()),
        final_score: if admission_cfg.selection_module_enabled {
            registration
                .final_score
                .as_ref()
                .map(|s| s.to_string())
                .unwrap_or_else(|| "-".to_owned())
        } else {
            "-".to_owned()
        },
        reregistration_status: if admission_cfg.reregistration_module_enabled {
            rereg
                .as_ref()
                .map(|rr| rr.status.to_uppercase())
                .unwrap_or_else(|| "PENDING".to_owned())
        } else {
            "-".to_owned()
        },
        qr_token: registration.qr_token.clone(),
        qr_base_url: qr_base_url.map(str::to_owned),
        generated_at: datetime::format_now_long(&dt_cfg),
    };

    let bytes = documents::generate_acceptance_letter_pdf(&pdf_data);
    let disposition = format!("inline; filename=\"surat-lulus-spmb-{reg_number}.pdf\"");

    Ok(bytes.with_headers([
        ("content-type", "application/pdf"),
        ("content-disposition", disposition.as_str()),
        ("cache-control", "no-store"),
    ]))
}

pub async fn confirm_reregistration(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    input: ValidRequest<ConfirmReregistrationInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    if registration.user_id != user.id {
        laravel::abort!(404);
    }

    if registration.status != "accepted" {
        invalid!(status => "Konfirmasi daftar ulang hanya tersedia bagi peserta yang dinyatakan diterima.");
    }

    let mut rereg = Reregistration::query()
        .filter(Reregistration::registration_id.eq(registration.id))
        .first_or_fail()
        .await?;

    if rereg.status == "verified" || rereg.status == "withdrawn" {
        invalid!(status => "Status daftar ulang Anda sudah difinalisasi oleh panitia.");
    }

    update!(rereg {
        status: "confirmed".to_owned(),
        applicant_note: form.applicant_note.clone(),
        confirmed_at: Some(laravel::now()),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "reregistration.confirm",
        "Reregistration",
        Some(rereg.id.to_string()),
        format!(
            "Pendaftar {} mengonfirmasi kesediaan daftar ulang",
            registration.full_name
        ),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    let rereg_majors: Vec<u64> = rereg.accepted_major_id.into_iter().collect();
    let _ = in_app_notifications::notify_admins(in_app_notifications::AdminNotificationInput {
        permission_key: Some("reregistrations.manage"),
        major_ids: &rereg_majors,
        exclude_user_id: None,
        category: "reregistration_confirmed",
        severity: "success",
        title: format!("Konfirmasi Daftar Ulang: {}", registration.full_name),
        body: format!(
            "Calon murid mengonfirmasi kesediaan daftar ulang ({}).",
            registration.registration_number.as_deref().unwrap_or("Diterima")
        ),
        action_url: Some("/admin/reregistrations".to_owned()),
        entity_type: Some("Reregistration"),
        entity_id: Some(rereg.id),
    })
    .await;

    inertia::flash(
        "toast",
        "Konfirmasi daftar ulang berhasil dikirim! Panitia akan segera memverifikasi kehadiran daftar ulang Anda.",
    )?;

    Ok(redirect!(index))
}

async fn load_school_logo_pdf_jpeg(school: &SchoolSetting) -> Option<Vec<u8>> {
    let path = school.school_logo_pdf_path.as_deref()?;
    let disk = storage::disk("local").ok()?;
    disk.get(path).await.ok().map(|b| b.to_vec())
}

pub(crate) async fn render_form_pdf_response(
    registration: &Registration,
    as_download: bool,
    qr_base_url: Option<&str>,
) -> laravel::Result<Response> {
    let school = SchoolSetting::current().await?;
    let sheet = crate::actions::form_print::build_filled_form_sheet(registration, qr_base_url).await?;
    let assets = crate::actions::form_print::load_print_pdf_assets(&school).await;
    let bytes = documents::generate_registration_form_pdf(&sheet, &assets);
    let reg_slug = sheet
        .registration_number
        .as_deref()
        .unwrap_or("formulir")
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' { c } else { '-' })
        .collect::<String>();
    let disp_kind = if as_download { "attachment" } else { "inline" };
    let disposition = format!("{disp_kind}; filename=\"formulir-spmb-{reg_slug}.pdf\"");

    Ok(bytes.with_headers([
        ("content-type", "application/pdf"),
        ("content-disposition", disposition.as_str()),
        ("cache-control", "no-store"),
    ]))
}

pub(crate) async fn render_blank_form_pdf_response(as_download: bool) -> laravel::Result<Response> {
    let school = SchoolSetting::current().await?;
    let sheet = crate::actions::form_print::build_blank_form_sheet().await?;
    let assets = crate::actions::form_print::load_print_pdf_assets(&school).await;
    let bytes = documents::generate_registration_form_pdf(&sheet, &assets);
    let disp_kind = if as_download { "attachment" } else { "inline" };
    let disposition = format!("{disp_kind}; filename=\"formulir-kosong-spmb.pdf\"");

    Ok(bytes.with_headers([
        ("content-type", "application/pdf"),
        ("content-disposition", disposition.as_str()),
        ("cache-control", "no-store"),
    ]))
}

pub async fn download_form_pdf(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    Query(query): Query<crate::actions::form_print::PdfDownloadQuery>,
    request: Request,
) -> laravel::Result<Response> {
    if registration.user_id != user.id {
        laravel::abort!(404);
    }
    let as_download = query.download.as_deref() == Some("1");
    let origin = crate::actions::seo::resolve_request_origin(&request);
    render_form_pdf_response(&registration, as_download, Some(&origin)).await
}

pub async fn show_form_print(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    request: Request,
) -> laravel::Result<Page> {
    if registration.user_id != user.id {
        laravel::abort!(404);
    }
    let origin = crate::actions::seo::resolve_request_origin(&request);
    let sheet = crate::actions::form_print::build_filled_form_sheet(&registration, Some(&origin)).await?;
    let pdf_url = format!("/portal/registrations/{}/form.pdf?download=1", registration.id);
    Ok(inertia::render(
        "Print/RegistrationFormPrint",
        props! {
            sheet => sheet,
            pdfUrl => pdf_url,
            backUrl => "/portal",
            backLabel => "Kembali ke Portal Pendaftar",
        },
    ))
}
