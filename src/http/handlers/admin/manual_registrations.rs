use std::collections::{HashMap, HashSet};

use laravel::auth::Authenticated;
use laravel::http::UploadedFile;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::storage;
use laravel::str as lstr;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::actions::{form_fields as ff_actions, in_app_notifications, rbac, registration as reg_actions};
use crate::jobs;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, FormField, Major, ParentsInfo, Registration, RegistrationDocument,
    RegistrationMajorChoice, SchoolSetting, TrackDocumentRequirement, User, WaveTrack,
};
use crate::support::digits;

#[laravel::input]
#[validate(authenticated)]
pub struct ManualRegistrationInput {
    pub wave_id: u64,
    pub track_id: u64,
    #[serde(default)]
    pub major_ids: Vec<u64>,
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
    #[validate(max_length(190))]
    pub applicant_email: Option<String>,
    #[validate(max_length(64))]
    pub initial_password: Option<String>,
    #[validate(max_length(24))]
    pub initial_status: Option<String>,
    #[serde(default)]
    pub send_whatsapp: bool,
    pub custom_fields: Option<Value>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct AdminUploadDocumentInput {
    #[validate(required, max_kilobytes(10240))]
    pub file: UploadedFile,
}

#[derive(Deserialize)]
pub struct AdminUploadDocParams {
    requirement_id: u64,
}

#[derive(Serialize)]
struct ManualTrackOption {
    id: u64,
    academic_year_id: u64,
    code: String,
    name: String,
    description: Option<String>,
    max_major_choices: i16,
    wave_ids: Vec<u64>,
}

pub async fn create(Authenticated(actor): Authenticated<User>) -> laravel::Result<Page> {
    let scoped_majors = rbac::user_scoped_major_ids(&actor).await?;
    let can_direct_verify = rbac::user_has_permission(&actor, "registrations.verify").await?;
    let can_direct_accept = can_direct_verify || rbac::user_has_permission(&actor, "selection.finalize").await?;

    let active_year = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first()
        .await?;

    let waves = if let Some(ref year) = active_year {
        AdmissionWave::query()
            .filter(AdmissionWave::academic_year_id.eq(year.id))
            .order_by(AdmissionWave::registration_start_date.asc())
            .get()
            .await?
    } else {
        AdmissionWave::query().order_by(AdmissionWave::id.desc()).get().await?
    };

    let tracks = if let Some(ref year) = active_year {
        AdmissionTrack::query()
            .filter(AdmissionTrack::academic_year_id.eq(year.id) & AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .get()
            .await?
    } else {
        AdmissionTrack::query()
            .filter(AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .get()
            .await?
    };

    let track_ids: Vec<u64> = tracks.iter().map(|t| t.id).collect();
    let mut wave_links = WaveTrack::wave_ids_by_track(&track_ids).await?;
    let track_options: Vec<ManualTrackOption> = tracks
        .into_iter()
        .map(|t| {
            let wave_ids = wave_links.remove(&t.id).unwrap_or_default();
            ManualTrackOption {
                id: t.id,
                academic_year_id: t.academic_year_id,
                code: t.code,
                name: t.name,
                description: t.description,
                max_major_choices: t.max_major_choices,
                wave_ids,
            }
        })
        .collect();

    let mut majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .order_by(Major::id.asc())
        .get()
        .await?;

    if let Some(ref allowed) = scoped_majors {
        let allowed_set: HashSet<u64> = allowed.iter().copied().collect();
        majors.retain(|m| allowed_set.contains(&m.id));
    }

    let form_fields = FormField::ensure_defaults().await?;
    let school = SchoolSetting::current().await?;
    let form_config = school.effective_form_config();

    Ok(inertia::render(
        "Admin/Registrations/Create",
        props! {
            activeYear => active_year,
            waves => waves,
            tracks => track_options,
            majors => majors,
            formFields => form_fields,
            formConfig => form_config,
            scopedMajorIds => scoped_majors,
            canDirectVerify => can_direct_verify,
            canDirectAccept => can_direct_accept,
        },
    ))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<ManualRegistrationInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let scoped_majors = rbac::user_scoped_major_ids(&actor).await?;

    let school = SchoolSetting::current().await?;
    let admission_cfg = school.effective_admission_config();

    let wave = AdmissionWave::find_or_fail(form.wave_id).await?;
    let track = AdmissionTrack::find_or_fail(form.track_id).await?;
    if !track.is_active || track.academic_year_id != wave.academic_year_id {
        invalid!(track_id => "Jalur pendaftaran tidak valid untuk gelombang yang dipilih.");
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

    if let Some(ref allowed) = scoped_majors
        && !unique_majors.is_empty()
    {
        let allowed_set: HashSet<u64> = allowed.iter().copied().collect();
        if !unique_majors.iter().any(|id| allowed_set.contains(id)) {
            invalid!(major_ids => "Minimal satu pilihan jurusan harus berada dalam cakupan role Anda.");
        }
    }

    // Validate configured form fields (system required + custom fields)
    let form_fields = FormField::ensure_defaults().await?;
    let nisn_required = reg_actions::is_nisn_required(&form_fields);

    // Strict numeric validation on identifier & phone fields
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

    // Check duplicate NISN in the same academic year (when NISN is provided)
    let year_wave_ids: Vec<u64> = AdmissionWave::query()
        .filter(AdmissionWave::academic_year_id.eq(wave.academic_year_id))
        .get()
        .await?
        .into_iter()
        .map(|w| w.id)
        .collect();
    if let Some(ref nisn_val) = clean_nisn
        && !year_wave_ids.is_empty()
    {
        let duplicate_nisn = Registration::query()
            .filter(
                Registration::wave_id.is_in(&year_wave_ids)
                    & Registration::nisn.eq(nisn_val)
                    & Registration::status.ne("rejected"),
            )
            .exists()
            .await?;
        if duplicate_nisn {
            invalid!(nisn => "NISN ini sudah terdaftar pada tahun ajaran yang sama.");
        }
    }
    if let Some(ref nik_val) = clean_nik
        && !year_wave_ids.is_empty()
    {
        let duplicate_nik = Registration::query()
            .filter(
                Registration::wave_id.is_in(&year_wave_ids)
                    & Registration::nik.eq(nik_val)
                    & Registration::status.ne("rejected"),
            )
            .exists()
            .await?;
        if duplicate_nik {
            invalid!(nik => "NIK ini sudah terdaftar pada tahun ajaran yang sama.");
        }
    }

    // Resolve or create applicant User account
    let raw_email = form
        .applicant_email
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty());

    let (applicant_user, generated_cred_note): (User, Option<String>) = if let Some(email) = raw_email {
        if let Some(existing_user) = User::query().filter(User::email.eq(&email)).first().await? {
            if existing_user.user_type != "applicant" {
                invalid!(applicant_email => "Alamat email tersebut sudah digunakan oleh akun panitia/admin.");
            }
            let already_in_wave = Registration::query()
                .filter(Registration::user_id.eq(existing_user.id) & Registration::wave_id.eq(wave.id))
                .exists()
                .await?;
            if already_in_wave {
                invalid!(applicant_email => "Akun pendaftar ini sudah memiliki pendaftaran di gelombang tersebut.");
            }
            (existing_user, None)
        } else {
            let plain_password = form
                .initial_password
                .as_deref()
                .map(str::trim)
                .filter(|p| p.len() >= 8)
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| format!("Spmb{}", &lstr::ulid().to_string()[..6]));
            let created_user = create!(User {
                name: form.full_name.trim().to_owned(),
                email: email.clone(),
                phone: Some(clean_phone_wa.clone()),
                previous_school_name: Some(form.previous_school_name.trim().to_owned()),
                birth_date: form.birth_date,
                nisn: clean_nisn.clone(),
                user_type: "applicant".to_owned(),
                is_super_admin: false,
                is_active: true,
                password: plain_password.as_str(),
            })
            .await?;
            let nisn_note = clean_nisn
                .as_deref()
                .map(|n| format!(" / NISN: {n}"))
                .unwrap_or_default();
            (
                created_user,
                Some(format!(
                    "Akun portal dibuat (WA: {clean_phone_wa}{nisn_note} / Sandi: {plain_password})."
                )),
            )
        }
    } else {
        let safe_nisn_slug: String = clean_nisn
            .as_deref()
            .unwrap_or("")
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .take(16)
            .collect();
        let suffix = lstr::uuid().to_string().replace('-', "");
        let auto_email = if safe_nisn_slug.is_empty() {
            format!("manual.{}@pendaftar.spmb.local", &suffix[..16])
        } else {
            format!("nisn.{}.{}@pendaftar.spmb.local", safe_nisn_slug, &suffix[..12])
        };
        let plain_password = form
            .initial_password
            .as_deref()
            .map(str::trim)
            .filter(|p| p.len() >= 8)
            .map(ToOwned::to_owned)
            .unwrap_or_else(|| format!("Spmb{}", &lstr::ulid().to_string()[..6]));
        let created_user = create!(User {
            name: form.full_name.trim().to_owned(),
            email: auto_email,
            phone: Some(clean_phone_wa.clone()),
            previous_school_name: Some(form.previous_school_name.trim().to_owned()),
            birth_date: form.birth_date,
            nisn: clean_nisn.clone(),
            user_type: "applicant".to_owned(),
            is_super_admin: false,
            is_active: true,
            password: plain_password.as_str(),
        })
        .await?;
        let nisn_note = clean_nisn
            .as_deref()
            .map(|n| format!(" / NISN: {n}"))
            .unwrap_or_default();
        (
            created_user,
            Some(format!(
                "Akun login WA: {clean_phone_wa}{nisn_note} · Sandi: {plain_password}."
            )),
        )
    };

    let year = AcademicYear::find_or_fail(wave.academic_year_id).await?;
    let needs_payment = reg_actions::requires_registration_payment(&school, &wave, &track);
    let can_direct_verify = rbac::user_has_permission(&actor, "registrations.verify").await?;
    let can_direct_accept = can_direct_verify || rbac::user_has_permission(&actor, "selection.finalize").await?;

    let requested_status = form.initial_status.as_deref().unwrap_or("submitted");
    let wants_accept = !needs_payment
        && ((requested_status == "accepted" && can_direct_accept)
            || (requested_status == "submitted" && admission_cfg.is_auto_accept()));

    let (status, verified_at, verified_by) = if wants_accept {
        ("accepted".to_owned(), Some(laravel::now().timestamp()), Some(actor.id))
    } else if requested_status == "verified" && can_direct_verify && !needs_payment {
        ("verified".to_owned(), Some(laravel::now().timestamp()), Some(actor.id))
    } else if needs_payment {
        ("pending_payment".to_owned(), None, None)
    } else {
        ("submitted".to_owned(), None, None)
    };

    let gender = match form.gender.as_str() {
        "P" => "P",
        _ => "L",
    }
    .to_owned();

    let parents = ParentsInfo {
        father_name: form.father_name.clone(),
        father_phone: clean_father_phone,
        father_job: form.father_job.clone(),
        mother_name: form.mother_name.clone(),
        mother_phone: clean_mother_phone,
        mother_job: form.mother_job.clone(),
        guardian_name: form.guardian_name.clone(),
        guardian_phone: clean_guardian_phone,
    };

    let mut registration = create!(Registration {
        qr_token: reg_actions::generate_qr_token(),
        user_id: applicant_user.id,
        wave_id: wave.id,
        track_id: track.id,
        status: status.clone(),
        full_name: form.full_name.trim().to_owned(),
        nisn: clean_nisn,
        nik: clean_nik,
        gender: Some(gender),
        birth_place: Some(form.birth_place.trim().to_owned()),
        birth_date: form.birth_date,
        religion: form.religion.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty()),
        phone_wa: Some(clean_phone_wa),
        address_full: Some(form.address_full.trim().to_owned()),
        previous_school_name: Some(form.previous_school_name.trim().to_owned()),
        previous_school_npsn: clean_npsn,
        graduation_year: form.graduation_year,
        parents_json: Some(parents),
        input_source: "admin_manual".to_owned(),
        created_by_admin_id: Some(actor.id),
        custom_fields_json: Some(clean_custom_fields),
        submitted_at: Some(laravel::now().timestamp()),
        verified_at: verified_at,
        verified_by: verified_by,
    })
    .await?;

    let reg_number = reg_actions::generate_registration_number(&year.name, registration.id);
    update!(registration {
        registration_number: Some(reg_number.clone()),
    })
    .await?;

    reg_actions::sync_major_choices(registration.id, &unique_majors).await?;

    if wants_accept {
        let accepted_major_id = unique_majors.first().copied();
        let summary = format!(
            "Panitia {} menyimpan input manual langsung Diterima: {} ({reg_number})",
            actor.name, registration.full_name
        );
        let (updated_reg, _) = reg_actions::finalize_acceptance(
            &school,
            &wave,
            registration,
            reg_actions::AcceptRegistrationOptions {
                actor_user_id: Some(actor.id),
                accepted_major_id,
                admin_note: Some("Diterima langsung saat input manual panitia".to_owned()),
                allow_over_quota: !admission_cfg.strict_quota_enforcement,
                ip_address: Some(request.ip().to_string()),
                audit_action: "registration.manual_accept",
                audit_summary: summary,
                send_whatsapp: form.send_whatsapp,
            },
        )
        .await?;
        registration = updated_reg;
    }

    if needs_payment {
        let _ = reg_actions::ensure_registration_invoice(&registration, &wave).await?;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "registration.manual_create",
        "Registration",
        Some(registration.id.to_string()),
        format!(
            "Panitia {} mendaftarkan siswa manual: {} ({})",
            actor.name, registration.full_name, reg_number
        ),
        None,
        Some(json!({
            "registration_number": reg_number,
            "status": status,
            "input_source": "admin_manual",
        })),
        Some(request.ip().to_string()),
    )
    .await;

    if form.send_whatsapp
        && let Some(ref phone) = registration.phone_wa
    {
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

    let _ = in_app_notifications::notify_admins(in_app_notifications::AdminNotificationInput {
        permission_key: Some("registrations.view"),
        major_ids: &unique_majors,
        exclude_user_id: Some(actor.id),
        category: "applicant_manual_created",
        severity: "info",
        title: format!("Input Manual Baru: {}", registration.full_name),
        body: format!(
            "Panitia {} menambahkan pendaftar {} (Jalur {}).",
            actor.name, reg_number, track.name
        ),
        action_url: Some(format!("/admin/registrations/{}", registration.id)),
        entity_type: Some("Registration"),
        entity_id: Some(registration.id),
    })
    .await;

    let notify_cfg = school.effective_new_applicant_wa_config();
    if school.openwa_enabled && notify_cfg.enabled && notify_cfg.notify_on_manual_create {
        let primary_major_name = if let Some(&major_id) = unique_majors.first() {
            Major::find(major_id).await?.map(|m| m.name)
        } else {
            None
        };
        let status_label = match status.as_str() {
            "accepted" => "Diterima",
            "verified" => "Terverifikasi",
            "pending_payment" => "Menunggu Pembayaran",
            _ => "Antre Verifikasi",
        };
        let _ = jobs::notify_committee_new_applicant(
            &school,
            jobs::NewApplicantAlertPayload {
                event_kind: "manual_create",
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

    let toast_msg = match generated_cred_note {
        Some(note) => format!(
            "Pendaftar manual '{}' ({reg_number}) berhasil disimpan. {note}",
            registration.full_name
        ),
        None => format!(
            "Pendaftar manual '{}' ({reg_number}) berhasil disimpan.",
            registration.full_name
        ),
    };
    inertia::flash("toast", toast_msg)?;

    Ok(Redirect::to(format!("/admin/registrations/{}", registration.id)))
}

pub async fn upload_document(
    Authenticated(actor): Authenticated<User>,
    registration: Registration,
    Params(params): Params<AdminUploadDocParams>,
    input: ValidRequest<AdminUploadDocumentInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if let Some(scoped_majors) = rbac::user_scoped_major_ids(&actor).await? {
        let allowed = RegistrationMajorChoice::query()
            .filter(
                RegistrationMajorChoice::registration_id.eq(registration.id)
                    & RegistrationMajorChoice::major_id.is_in(&scoped_majors),
            )
            .exists()
            .await?;
        if !allowed {
            laravel::abort!(404);
        }
    }

    let requirement = TrackDocumentRequirement::find_or_fail(params.requirement_id).await?;
    if requirement.track_id != registration.track_id {
        laravel::abort!(404);
    }

    let max_bytes = (requirement.max_size_kb.max(100) as u64) * 1024;
    if form.file.size() > max_bytes {
        invalid!(file => "Ukuran berkas melebihi batas maksimum persyaratan.");
    }

    let allowed_exts: Vec<String> = requirement
        .allowed_mimes
        .split(',')
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect();

    let detected_ext = form.file.extension().map(|s| s.to_lowercase()).unwrap_or_default();

    if !allowed_exts.is_empty() && !allowed_exts.iter().any(|ext| ext == &detected_ext) {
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
    let now_ts = laravel::now().timestamp();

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
            status: "approved".to_owned(),
            reviewer_note: Some("Diunggah langsung oleh panitia".to_owned()),
            reviewed_by: Some(actor.id),
            reviewed_at: Some(now_ts),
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
            status: "approved".to_owned(),
            reviewer_note: Some("Diunggah langsung oleh panitia".to_owned()),
            reviewed_by: Some(actor.id),
            reviewed_at: Some(now_ts),
        })
        .await?;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "registration_document.admin_upload",
        "Registration",
        Some(registration.id.to_string()),
        format!(
            "Panitia {} mengunggah berkas '{}' atas nama {}",
            actor.name, requirement.label, registration.full_name
        ),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!("Berkas '{}' berhasil diunggah dan disetujui.", requirement.label),
    )?;

    Ok(Redirect::to(format!("/admin/registrations/{}", registration.id)))
}
