use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::db::{self, col};
use laravel::hash;
use laravel::http::Request;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::storage::{self, FileResponse};
use laravel::str as lstr;
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::actions::{in_app_notifications, rbac, registration as reg_actions, selection as sel_actions};
use crate::http::handlers::applicant;
use crate::jobs;
use crate::models::{
    AdmissionTrack, AdmissionWave, FormField, Invoice, Major, Payment, Registration, RegistrationDocument,
    RegistrationMajorChoice, RegistrationScore, Reregistration, SchoolSetting, TrackDocumentRequirement,
    TrackScoringComponent, User,
};

#[laravel::query]
#[derive(Clone, Default, Serialize)]
pub struct RegistrationFilterQuery {
    pub wave_id: Option<u64>,
    pub track_id: Option<u64>,
    pub status: Option<String>,
    pub q: Option<String>,
    pub per_page: Option<u64>,
    pub page: Option<u64>,
}

#[derive(Serialize)]
struct RegistrationFilterAppend {
    #[serde(skip_serializing_if = "Option::is_none")]
    wave_id: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    track_id: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    status: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    q: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    per_page: Option<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct VerifyDocumentInput {
    #[validate(required, max_length(24))]
    pub status: String,
    #[validate(max_length(500))]
    pub reviewer_note: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateRegistrationStatusInput {
    #[validate(required, max_length(32))]
    pub status: String,
    #[validate(max_length(1000))]
    pub revision_note: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct AcceptRegistrationDirectInput {
    pub accepted_major_id: Option<u64>,
    #[validate(max_length(500))]
    pub admin_note: Option<String>,
    #[serde(default)]
    pub allow_over_quota: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct BulkAcceptRegistrationsInput {
    #[serde(default)]
    pub registration_ids: Vec<u64>,
    pub accepted_major_id: Option<u64>,
    #[validate(max_length(500))]
    pub admin_note: Option<String>,
    #[serde(default)]
    pub allow_over_quota: bool,
}

#[derive(Serialize)]
struct AvailableMajorQuotaOption {
    id: u64,
    code: String,
    name: String,
    quota: i32,
    accepted_count: u64,
    is_applicant_choice: bool,
}

#[laravel::input]
pub struct ScoreEntryInput {
    pub scoring_component_id: u64,
    pub raw_value: Decimal,
    #[validate(max_length(500))]
    pub notes: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SaveScoresInput {
    #[serde(default)]
    pub entries: Vec<ScoreEntryInput>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ResetApplicantPasswordInput {
    #[validate(max_length(64))]
    pub new_password: Option<String>,
    #[serde(default)]
    pub send_whatsapp: bool,
}

#[derive(Serialize)]
struct RegistrationListRow {
    id: u64,
    registration_number: Option<String>,
    full_name: String,
    nisn: Option<String>,
    phone_wa: Option<String>,
    previous_school_name: Option<String>,
    status: String,
    input_source: String,
    wave_id: u64,
    wave_name: String,
    track_id: u64,
    track_name: String,
    major_choices: Vec<String>,
    uploaded_doc_count: usize,
    approved_doc_count: usize,
    final_score: Option<Decimal>,
    submitted_at: Option<String>,
    created_at: String,
    shared_wa_count: u64,
}

#[derive(Serialize)]
struct SharedWaRegistrationItem {
    id: u64,
    registration_number: Option<String>,
    full_name: String,
    nisn: Option<String>,
    previous_school_name: Option<String>,
    status: String,
}

#[derive(Serialize)]
struct ChoiceDetail {
    priority: i16,
    major_id: u64,
    major_code: String,
    major_name: String,
}

async fn ensure_in_major_scope(user: &User, registration_id: u64) -> laravel::Result<()> {
    let Some(scoped_majors) = rbac::user_scoped_major_ids(user).await? else {
        return Ok(());
    };

    let allowed = RegistrationMajorChoice::query()
        .filter(
            RegistrationMajorChoice::registration_id.eq(registration_id)
                & RegistrationMajorChoice::major_id.is_in(&scoped_majors),
        )
        .exists()
        .await?;

    if !allowed {
        laravel::abort!(404);
    }

    Ok(())
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<RegistrationFilterQuery>,
) -> laravel::Result<Page> {
    let scoped_majors = rbac::user_scoped_major_ids(&user).await?;
    let per_page = filter.per_page.unwrap_or(25).clamp(1, 500);
    let requested_page = filter.page.map(|p| p.max(1));
    let status_clean = filter
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all")
        .map(ToOwned::to_owned);
    let q_clean = filter
        .q
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(120).collect::<String>());

    let waves = AdmissionWave::query().order_by(AdmissionWave::id.desc()).get().await?;
    let tracks = AdmissionTrack::query()
        .order_by(AdmissionTrack::sort_order.asc())
        .get()
        .await?;
    let majors = Major::query().order_by(Major::sort_order.asc()).get().await?;

    let wave_map: HashMap<u64, String> = waves.iter().map(|w| (w.id, w.name.clone())).collect();
    let track_map: HashMap<u64, String> = tracks.iter().map(|t| (t.id, t.name.clone())).collect();
    let major_map: HashMap<u64, (String, String)> = majors
        .iter()
        .map(|m| (m.id, (m.code.clone(), m.name.clone())))
        .collect();

    // Include newly registered drafts so committee staff immediately see applicants who stopped after /daftar
    let mut base_query = Registration::query();

    if let Some(ref allowed_majors) = scoped_majors {
        let allowed_i64: Vec<i64> = allowed_majors.iter().map(|&id| id as i64).collect();
        let scoped_reg_ids = db::table("registration_major_choices")
            .select(["registration_id"])
            .filter(col("major_id").is_in(&allowed_i64));
        base_query = base_query.filter(Registration::id.is_in(scoped_reg_ids));
    }
    if let Some(wave_id) = filter.wave_id {
        base_query = base_query.filter(Registration::wave_id.eq(wave_id));
    }
    if let Some(track_id) = filter.track_id {
        base_query = base_query.filter(Registration::track_id.eq(track_id));
    }
    if let Some(ref st) = status_clean {
        if st == "accepted_all" {
            base_query =
                base_query.filter(Registration::status.eq("accepted") | Registration::status.eq("reregistered"));
        } else {
            base_query = base_query.filter(Registration::status.eq(st.as_str()));
        }
    }
    if let Some(ref needle) = q_clean {
        base_query = base_query.filter(
            Registration::full_name.contains(needle)
                | Registration::registration_number.contains(needle)
                | Registration::nisn.contains(needle)
                | Registration::previous_school_name.contains(needle)
                | Registration::phone_wa.contains(needle),
        );
    }

    let mut paginator = base_query
        .clone()
        .order_by(Registration::id.desc())
        .paginate(per_page)
        .page(requested_page)
        .await?;

    if paginator.items().is_empty() && paginator.total() > 0 {
        let last = paginator.last_page().max(1);
        paginator = base_query
            .order_by(Registration::id.desc())
            .paginate(per_page)
            .page(Some(last))
            .await?;
    }

    let reg_ids: Vec<u64> = paginator.items().iter().map(|r| r.id).collect();
    let mut choices_by_reg: HashMap<u64, Vec<RegistrationMajorChoice>> = HashMap::new();
    let mut docs_by_reg: HashMap<u64, Vec<RegistrationDocument>> = HashMap::new();
    let mut shared_wa_counts: HashMap<String, u64> = HashMap::new();

    if !reg_ids.is_empty() {
        for ch in RegistrationMajorChoice::query()
            .filter(RegistrationMajorChoice::registration_id.is_in(&reg_ids))
            .order_by(RegistrationMajorChoice::priority.asc())
            .get()
            .await?
        {
            choices_by_reg.entry(ch.registration_id).or_default().push(ch);
        }

        for doc in RegistrationDocument::query()
            .filter(RegistrationDocument::registration_id.is_in(&reg_ids))
            .get()
            .await?
        {
            docs_by_reg.entry(doc.registration_id).or_default().push(doc);
        }

        let page_phones: Vec<String> = {
            let mut seen = std::collections::HashSet::new();
            paginator
                .items()
                .iter()
                .filter_map(|r| {
                    r.phone_wa
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(ToOwned::to_owned)
                })
                .filter(|p| seen.insert(p.clone()))
                .collect()
        };
        if !page_phones.is_empty() {
            for r in Registration::query()
                .filter(Registration::phone_wa.is_in(&page_phones))
                .get()
                .await?
            {
                if let Some(p) = r.phone_wa.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                    *shared_wa_counts.entry(p.to_owned()).or_insert(0) += 1;
                }
            }
        }
    }

    let append_params = RegistrationFilterAppend {
        wave_id: filter.wave_id,
        track_id: filter.track_id,
        status: status_clean.clone(),
        q: q_clean.clone(),
        per_page: (per_page != 25).then_some(per_page),
    };

    let registrations = paginator
        .map(|reg| {
            let reg_choices = choices_by_reg.remove(&reg.id).unwrap_or_default();
            let reg_docs = docs_by_reg.remove(&reg.id).unwrap_or_default();
            let approved_doc_count = reg_docs.iter().filter(|d| d.status == "approved").count();
            let major_labels: Vec<String> = reg_choices
                .iter()
                .map(|c| {
                    if let Some((code, name)) = major_map.get(&c.major_id) {
                        format!("#{} {} ({})", c.priority, code, name)
                    } else {
                        format!("#{} #{}", c.priority, c.major_id)
                    }
                })
                .collect();
            let shared_wa_count = reg
                .phone_wa
                .as_deref()
                .map(str::trim)
                .and_then(|p| shared_wa_counts.get(p).copied())
                .unwrap_or(0);

            RegistrationListRow {
                id: reg.id,
                registration_number: reg.registration_number,
                full_name: reg.full_name,
                nisn: reg.nisn,
                phone_wa: reg.phone_wa,
                previous_school_name: reg.previous_school_name,
                status: reg.status,
                input_source: reg.input_source,
                wave_id: reg.wave_id,
                wave_name: wave_map.get(&reg.wave_id).cloned().unwrap_or_else(|| "—".to_owned()),
                track_id: reg.track_id,
                track_name: track_map.get(&reg.track_id).cloned().unwrap_or_else(|| "—".to_owned()),
                major_choices: major_labels,
                uploaded_doc_count: reg_docs.len(),
                approved_doc_count,
                final_score: reg.final_score,
                submitted_at: reg.submitted_at.map(|t| t.to_string()),
                created_at: reg.created_at.to_string(),
                shared_wa_count,
            }
        })
        .appends(&append_params);

    let active_majors_prop: Vec<_> = majors
        .iter()
        .filter(|m| {
            m.is_active
                && scoped_majors
                    .as_ref()
                    .map(|allowed| allowed.contains(&m.id))
                    .unwrap_or(true)
        })
        .map(|m| json!({ "id": m.id, "code": m.code, "name": m.name }))
        .collect();

    Ok(inertia::render(
        "Admin/Registrations/Index",
        props! {
            registrations => registrations,
            waves => waves,
            tracks => tracks,
            majors => active_majors_prop,
            scopedMajorIds => scoped_majors,
            filters => json!({
                "wave_id": filter.wave_id,
                "track_id": filter.track_id,
                "status": status_clean.unwrap_or_else(|| "all".to_owned()),
                "q": q_clean.unwrap_or_default(),
                "per_page": per_page,
            }),
        },
    ))
}

pub async fn show(Authenticated(user): Authenticated<User>, registration: Registration) -> laravel::Result<Page> {
    ensure_in_major_scope(&user, registration.id).await?;

    let school = SchoolSetting::current().await?;
    let wave = AdmissionWave::find_or_fail(registration.wave_id).await?;
    let track = AdmissionTrack::find_or_fail(registration.track_id).await?;
    let requires_payment = reg_actions::requires_registration_payment(&school, &wave, &track);

    let choices_raw = RegistrationMajorChoice::query()
        .filter(RegistrationMajorChoice::registration_id.eq(registration.id))
        .order_by(RegistrationMajorChoice::priority.asc())
        .get()
        .await?;

    let choice_major_ids: Vec<u64> = choices_raw.iter().map(|c| c.major_id).collect();
    let choice_major_map: HashMap<u64, Major> = if choice_major_ids.is_empty() {
        HashMap::new()
    } else {
        Major::query()
            .filter(Major::id.is_in(&choice_major_ids))
            .get()
            .await?
            .into_iter()
            .map(|m| (m.id, m))
            .collect()
    };

    let choices: Vec<ChoiceDetail> = choices_raw
        .into_iter()
        .filter_map(|ch| {
            choice_major_map.get(&ch.major_id).map(|m| ChoiceDetail {
                priority: ch.priority,
                major_id: m.id,
                major_code: m.code.clone(),
                major_name: m.name.clone(),
            })
        })
        .collect();

    let requirements = TrackDocumentRequirement::query()
        .filter(TrackDocumentRequirement::track_id.eq(track.id))
        .order_by(TrackDocumentRequirement::sort_order.asc())
        .get()
        .await?;

    let documents = RegistrationDocument::query()
        .filter(RegistrationDocument::registration_id.eq(registration.id))
        .order_by(RegistrationDocument::id.asc())
        .get()
        .await?;

    let scoring_components = TrackScoringComponent::query()
        .filter(TrackScoringComponent::track_id.eq(track.id) & TrackScoringComponent::is_active.eq(true))
        .order_by(TrackScoringComponent::tie_breaker_priority.asc())
        .order_by(TrackScoringComponent::id.asc())
        .get()
        .await?;

    let scores = RegistrationScore::query()
        .filter(RegistrationScore::registration_id.eq(registration.id))
        .get()
        .await?;

    let invoice = if requires_payment {
        Invoice::query()
            .filter(Invoice::registration_id.eq(registration.id) & Invoice::purpose.eq("registration_fee"))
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

    let reregistration = Reregistration::query()
        .filter(Reregistration::registration_id.eq(registration.id))
        .first()
        .await?;

    let form_fields = FormField::ensure_defaults().await?;

    let scoped_majors = rbac::user_scoped_major_ids(&user).await?;
    let choice_major_ids: std::collections::HashSet<u64> = choices.iter().map(|c| c.major_id).collect();
    let accepted_per_major = crate::http::handlers::admin::accepted::accepted_counts_by_major(wave.id).await?;
    let available_majors: Vec<AvailableMajorQuotaOption> = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .order_by(Major::id.asc())
        .get()
        .await?
        .into_iter()
        .filter(|m| {
            scoped_majors
                .as_ref()
                .map(|allowed| allowed.contains(&m.id))
                .unwrap_or(true)
        })
        .map(|m| AvailableMajorQuotaOption {
            id: m.id,
            code: m.code,
            name: m.name,
            quota: m.total_quota,
            accepted_count: accepted_per_major.get(&m.id).copied().unwrap_or(0),
            is_applicant_choice: choice_major_ids.contains(&m.id),
        })
        .collect();
    let shared_wa_registrations: Vec<SharedWaRegistrationItem> = if let Some(phone) = registration
        .phone_wa
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let mut q =
            Registration::query().filter(Registration::phone_wa.eq(phone) & Registration::id.ne(registration.id));
        if let Some(ref allowed_majors) = scoped_majors {
            let allowed_i64: Vec<i64> = allowed_majors.iter().map(|&id| id as i64).collect();
            let scoped_reg_ids = db::table("registration_major_choices")
                .select(["registration_id"])
                .filter(col("major_id").is_in(&allowed_i64));
            q = q.filter(Registration::id.is_in(scoped_reg_ids));
        }
        q.order_by(Registration::id.desc())
            .limit(25)
            .get()
            .await?
            .into_iter()
            .map(|r| SharedWaRegistrationItem {
                id: r.id,
                registration_number: r.registration_number,
                full_name: r.full_name,
                nisn: r.nisn,
                previous_school_name: r.previous_school_name,
                status: r.status,
            })
            .collect()
    } else {
        Vec::new()
    };

    Ok(inertia::render(
        "Admin/Registrations/Show",
        props! {
            registration => registration,
            wave => wave,
            track => track,
            majorChoices => choices,
            requirements => requirements,
            uploadedDocuments => documents,
            scoringComponents => scoring_components,
            scores => scores,
            requiresPayment => requires_payment,
            invoice => invoice,
            payments => payments,
            reregistration => reregistration,
            availableMajors => available_majors,
            formFields => form_fields,
            sharedWaRegistrations => shared_wa_registrations,
        },
    ))
}

pub async fn verify_document(
    Authenticated(user): Authenticated<User>,
    mut registration_document: RegistrationDocument,
    input: ValidRequest<VerifyDocumentInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    ensure_in_major_scope(&user, registration_document.registration_id).await?;

    let status = match form.status.as_str() {
        "approved" | "revision_required" | "rejected" | "pending" => form.status.clone(),
        _ => invalid!(status => "Status verifikasi berkas tidak valid."),
    };

    if (status == "revision_required" || status == "rejected")
        && form.reviewer_note.as_deref().unwrap_or("").trim().is_empty()
    {
        invalid!(reviewer_note => "Berikan catatan alasan revisi atau penolakan berkas.");
    }

    let before_status = registration_document.status.clone();

    update!(registration_document {
        status: status.clone(),
        reviewer_note: form.reviewer_note.clone(),
        reviewed_by: Some(user.id),
        reviewed_at: Some(laravel::now()),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "registration_document.verify",
        "RegistrationDocument",
        Some(registration_document.id.to_string()),
        format!(
            "Verifikasi berkas #{} ({} -> {})",
            registration_document.id, before_status, status
        ),
        Some(json!({ "status": before_status })),
        Some(json!({ "status": status, "reviewer_note": form.reviewer_note })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Status verifikasi berkas berhasil diperbarui.")?;

    Ok(Redirect::to(format!(
        "/admin/registrations/{}",
        registration_document.registration_id
    )))
}

pub async fn update_status(
    Authenticated(user): Authenticated<User>,
    mut registration: Registration,
    input: ValidRequest<UpdateRegistrationStatusInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    ensure_in_major_scope(&user, registration.id).await?;

    let next_status = match form.status.as_str() {
        "submitted" | "under_review" | "revision_required" | "verified" | "accepted" | "rejected" => {
            form.status.clone()
        }
        _ => invalid!(status => "Status pendaftar tidak valid."),
    };

    if (next_status == "revision_required" || next_status == "rejected")
        && form.revision_note.as_deref().unwrap_or("").trim().is_empty()
    {
        invalid!(revision_note => "Catatan wajib diisi saat meminta revisi atau menolak pendaftaran.");
    }

    let school = SchoolSetting::current().await?;
    let admission_cfg = school.effective_admission_config();
    let wave = AdmissionWave::find_or_fail(registration.wave_id).await?;
    let track = AdmissionTrack::find_or_fail(registration.track_id).await?;

    if next_status == "accepted" {
        if registration.status == "draft" && !admission_cfg.allow_accept_from_draft {
            invalid!(status => "Pendaftar masih berstatus Draft. Aktifkan izin terima dari Draft di Pengaturan jika diperlukan.");
        }

        if reg_actions::requires_registration_payment(&school, &wave, &track) {
            let paid = Invoice::query()
                .filter(
                    Invoice::registration_id.eq(registration.id)
                        & Invoice::purpose.eq("registration_fee")
                        & Invoice::status.eq("paid"),
                )
                .exists()
                .await?;
            if !paid {
                invalid!(status => "Pembayaran formulir belum diverifikasi lunas oleh bagian keuangan.");
            }
        }

        let target_major_id =
            reg_actions::resolve_accepted_major_id(None, registration.id, admission_cfg.major_selection_enabled)
                .await?;

        if let Some(scoped) = rbac::user_scoped_major_ids(&user).await?
            && let Some(mid) = target_major_id
            && !scoped.contains(&mid)
        {
            laravel::abort!(403);
        }

        if admission_cfg.strict_quota_enforcement
            && let Some(mid) = target_major_id
            && let Some(major) = Major::find(mid).await?
            && major.total_quota > 0
        {
            let existing_rereg = Reregistration::query()
                .filter(Reregistration::registration_id.eq(registration.id))
                .first()
                .await?;
            let already_counted = matches!(registration.status.as_str(), "accepted" | "reregistered")
                && existing_rereg
                    .as_ref()
                    .is_some_and(|rr| rr.accepted_major_id == Some(major.id));
            if !already_counted {
                let counts = crate::http::handlers::admin::accepted::accepted_counts_by_major(wave.id).await?;
                let current_accepted = counts.get(&major.id).copied().unwrap_or(0);
                if current_accepted >= major.total_quota as u64 {
                    invalid!(status => format!(
                        "Kuota jurusan {} ({}) sudah penuh ({}/{}). Gunakan tombol Tetapkan Diterima untuk memilih jurusan lain atau izinkan melebihi kuota.",
                        major.code, major.name, current_accepted, major.total_quota
                    ));
                }
            }
        }

        let summary = format!(
            "Menetapkan {} diterima melalui keputusan status",
            registration.full_name
        );
        let (updated_reg, resolved_major) = reg_actions::finalize_acceptance(
            &school,
            &wave,
            registration,
            reg_actions::AcceptRegistrationOptions {
                actor_user_id: Some(user.id),
                accepted_major_id: target_major_id,
                admin_note: form.revision_note.clone(),
                allow_over_quota: false,
                ip_address: Some(request.ip().to_string()),
                audit_action: "registration.accept_direct",
                audit_summary: summary,
                send_whatsapp: true,
            },
        )
        .await?;

        let major_suffix = resolved_major
            .map(|m| format!(" di jurusan {} — {}", m.code, m.name))
            .unwrap_or_default();
        inertia::flash(
            "toast",
            format!("{} ditetapkan DITERIMA{major_suffix}.", updated_reg.full_name),
        )?;

        return Ok(Redirect::to(format!("/admin/registrations/{}", updated_reg.id)));
    }

    if next_status == "verified" {
        if reg_actions::requires_registration_payment(&school, &wave, &track) {
            let paid = Invoice::query()
                .filter(
                    Invoice::registration_id.eq(registration.id)
                        & Invoice::purpose.eq("registration_fee")
                        & Invoice::status.eq("paid"),
                )
                .exists()
                .await?;
            if !paid {
                invalid!(status => "Pembayaran formulir belum diverifikasi lunas oleh bagian keuangan.");
            }
        }

        let required_docs = TrackDocumentRequirement::query()
            .filter(
                TrackDocumentRequirement::track_id.eq(registration.track_id)
                    & TrackDocumentRequirement::is_required.eq(true),
            )
            .get()
            .await?;

        let uploaded = RegistrationDocument::query()
            .filter(RegistrationDocument::registration_id.eq(registration.id))
            .get()
            .await?;

        let doc_map: HashMap<u64, &RegistrationDocument> = uploaded.iter().map(|d| (d.requirement_id, d)).collect();

        for req in &required_docs {
            match doc_map.get(&req.id) {
                None => invalid!(status => "Tidak dapat memverifikasi: berkas wajib belum lengkap."),
                Some(doc) if doc.status == "revision_required" || doc.status == "rejected" => {
                    invalid!(status => "Tidak dapat memverifikasi: masih ada berkas wajib berstatus revisi/ditolak.");
                }
                _ => {}
            }
        }
    }

    let before_status = registration.status.clone();
    let was_accepted = matches!(before_status.as_str(), "accepted" | "reregistered");
    let verified_at = if next_status == "verified" {
        Some(laravel::now().timestamp())
    } else {
        registration.verified_at
    };
    let verified_by = if next_status == "verified" {
        Some(user.id)
    } else {
        registration.verified_by
    };

    update!(registration {
        status: next_status.clone(),
        revision_note: form.revision_note.clone(),
        verified_at: verified_at,
        verified_by: verified_by,
    })
    .await?;

    // If panitia reverts an accepted/reregistered student back to a non-accepted status, remove stale reregistration row
    if was_accepted {
        let existing_rereg = Reregistration::query()
            .filter(Reregistration::registration_id.eq(registration.id))
            .first()
            .await?;
        if let Some(rr) = existing_rereg {
            let _ = rr.delete().await;
        }
    }

    let _ = rbac::record_audit(
        Some(user.id),
        "registration.verify_status",
        "Registration",
        Some(registration.id.to_string()),
        format!(
            "Status pendaftar {} diubah ({} -> {})",
            registration.full_name, before_status, next_status
        ),
        Some(json!({ "status": before_status })),
        Some(json!({ "status": next_status, "revision_note": form.revision_note })),
        Some(request.ip().to_string()),
    )
    .await;

    let reg_num_display = registration.registration_number.as_deref().unwrap_or("—");
    match next_status.as_str() {
        "verified" => {
            let _ = in_app_notifications::notify_applicant(in_app_notifications::ApplicantNotificationInput {
                user_id: registration.user_id,
                category: "registration_verified",
                severity: "success",
                title: "Pendaftaran Terverifikasi Lengkap".to_owned(),
                body: format!("Berkas pendaftaran {reg_num_display} Anda telah diverifikasi lengkap oleh panitia."),
                action_url: Some("/portal".to_owned()),
                entity_type: Some("Registration"),
                entity_id: Some(registration.id),
            })
            .await;
        }
        "revision_required" => {
            let note = form.revision_note.as_deref().unwrap_or("-");
            let _ = in_app_notifications::notify_applicant(in_app_notifications::ApplicantNotificationInput {
                user_id: registration.user_id,
                category: "registration_revision",
                severity: "warning",
                title: "Permintaan Revisi Berkas".to_owned(),
                body: format!("Panitia meminta perbaikan pada pendaftaran {reg_num_display}: {note}"),
                action_url: Some("/portal".to_owned()),
                entity_type: Some("Registration"),
                entity_id: Some(registration.id),
            })
            .await;
        }
        "rejected" => {
            let note = form.revision_note.as_deref().unwrap_or("-");
            let _ = in_app_notifications::notify_applicant(in_app_notifications::ApplicantNotificationInput {
                user_id: registration.user_id,
                category: "registration_rejected",
                severity: "danger",
                title: "Pendaftaran Ditolak".to_owned(),
                body: format!("Pendaftaran {reg_num_display} belum dapat disetujui: {note}"),
                action_url: Some("/portal".to_owned()),
                entity_type: Some("Registration"),
                entity_id: Some(registration.id),
            })
            .await;
        }
        _ => {}
    }

    if let Some(ref phone) = registration.phone_wa {
        let school = SchoolSetting::current().await?;
        let reg_num = registration.registration_number.as_deref().unwrap_or("—");
        if next_status == "verified" {
            let _ = jobs::queue_template_if_enabled(
                "registration_verified",
                phone,
                &registration.full_name,
                Some(registration.id),
                &[
                    ("name", &registration.full_name),
                    ("school_name", &school.school_name),
                    ("registration_number", reg_num),
                ],
                "Halo {{name}}, berkas pendaftaran {{registration_number}} di {{school_name}} telah TERVERIFIKASI LENGKAP.",
            )
            .await;
        } else if next_status == "revision_required" {
            let note = form.revision_note.as_deref().unwrap_or("-");
            let _ = jobs::queue_template_if_enabled(
                "revision_required",
                phone,
                &registration.full_name,
                Some(registration.id),
                &[
                    ("name", &registration.full_name),
                    ("school_name", &school.school_name),
                    ("registration_number", reg_num),
                    ("note", note),
                ],
                "Halo {{name}} ({{registration_number}}), panitia meminta revisi: {{note}}.",
            )
            .await;
        }
    }

    inertia::flash("toast", "Keputusan verifikasi pendaftar berhasil disimpan.")?;

    Ok(Redirect::to(format!("/admin/registrations/{}", registration.id)))
}

/// Directly marks an applicant as accepted (`status = "accepted"`) and upserts their
/// `reregistrations` entry so they appear immediately in `/admin/accepted` and can download SKL.
/// Accessible to panitia with `registrations.verify` OR `selection.finalize` permission.
pub async fn accept_direct(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    input: ValidRequest<AcceptRegistrationDirectInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    ensure_in_major_scope(&user, registration.id).await?;

    let school = SchoolSetting::current().await?;
    let admission_cfg = school.effective_admission_config();

    if registration.status == "draft" && !admission_cfg.allow_accept_from_draft {
        invalid!(accepted_major_id => "Pendaftar masih berstatus Draft (belum mengirim formulir) dan opsi terima dari Draft sedang nonaktif.");
    }

    let target_major_id = reg_actions::resolve_accepted_major_id(
        form.accepted_major_id,
        registration.id,
        admission_cfg.major_selection_enabled,
    )
    .await?;

    if let Some(scoped) = rbac::user_scoped_major_ids(&user).await?
        && let Some(mid) = target_major_id
        && !scoped.contains(&mid)
    {
        laravel::abort!(403);
    }

    let target_major = if let Some(mid) = target_major_id {
        let Some(major) = Major::query()
            .filter(Major::id.eq(mid) & Major::is_active.eq(true))
            .first()
            .await?
        else {
            invalid!(accepted_major_id => "Jurusan tujuan yang dipilih tidak valid atau sedang nonaktif.");
        };
        Some(major)
    } else {
        None
    };

    let wave = AdmissionWave::find_or_fail(registration.wave_id).await?;
    let track = AdmissionTrack::find_or_fail(registration.track_id).await?;

    if reg_actions::requires_registration_payment(&school, &wave, &track) {
        let paid = Invoice::query()
            .filter(
                Invoice::registration_id.eq(registration.id)
                    & Invoice::purpose.eq("registration_fee")
                    & Invoice::status.eq("paid"),
            )
            .exists()
            .await?;
        if !paid {
            invalid!(accepted_major_id => "Pembayaran formulir belum diverifikasi lunas oleh bagian keuangan.");
        }
    }

    if admission_cfg.strict_quota_enforcement
        && !form.allow_over_quota
        && let Some(ref major) = target_major
        && major.total_quota > 0
    {
        let existing_rereg = Reregistration::query()
            .filter(Reregistration::registration_id.eq(registration.id))
            .first()
            .await?;
        let already_counted_in_target = matches!(registration.status.as_str(), "accepted" | "reregistered")
            && existing_rereg
                .as_ref()
                .is_some_and(|rr| rr.accepted_major_id == Some(major.id));

        if !already_counted_in_target {
            let counts = crate::http::handlers::admin::accepted::accepted_counts_by_major(wave.id).await?;
            let current_accepted = counts.get(&major.id).copied().unwrap_or(0);
            if current_accepted >= major.total_quota as u64 {
                invalid!(accepted_major_id => format!(
                    "Kuota jurusan {} ({}) sudah penuh ({}/{}). Aktifkan opsi izinkan melampaui kuota jika disetujui panitia.",
                    major.code, major.name, current_accepted, major.total_quota
                ));
            }
        }
    }

    let reg_id = registration.id;
    let summary = match target_major.as_ref() {
        Some(m) => format!(
            "Menetapkan {} diterima di jurusan {} ({})",
            registration.full_name, m.code, m.name
        ),
        None => format!("Menetapkan {} diterima", registration.full_name),
    };

    let (updated_reg, resolved_major) = reg_actions::finalize_acceptance(
        &school,
        &wave,
        registration,
        reg_actions::AcceptRegistrationOptions {
            actor_user_id: Some(user.id),
            accepted_major_id: target_major.as_ref().map(|m| m.id),
            admin_note: form.admin_note,
            allow_over_quota: form.allow_over_quota,
            ip_address: Some(request.ip().to_string()),
            audit_action: "registration.accept_direct",
            audit_summary: summary,
            send_whatsapp: true,
        },
    )
    .await?;

    let major_suffix = resolved_major
        .map(|m| format!(" di jurusan {} — {}", m.code, m.name))
        .unwrap_or_default();

    inertia::flash(
        "toast",
        format!("{} ditetapkan DITERIMA{major_suffix}.", updated_reg.full_name),
    )?;

    Ok(Redirect::to(format!("/admin/registrations/{reg_id}")))
}

/// Bulk-accepts selected applicants from `/admin/registrations` checkboxes in a single request.
/// Respects RBAC (`registrations.verify` or `selection.finalize`), `scoped_major_id`, payment rules,
/// and optional `strict_quota_enforcement`.
pub async fn bulk_accept(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<BulkAcceptRegistrationsInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let mut seen = std::collections::HashSet::new();
    let ids: Vec<u64> = form
        .registration_ids
        .into_iter()
        .filter(|&id| id > 0 && seen.insert(id))
        .take(200)
        .collect();

    if ids.is_empty() {
        invalid!(registration_ids => "Pilih minimal 1 pendaftar untuk ditetapkan diterima.");
    }

    let school = SchoolSetting::current().await?;
    let admission_cfg = school.effective_admission_config();
    let scoped_majors = rbac::user_scoped_major_ids(&user).await?;

    let override_major = if let Some(mid) = form.accepted_major_id.filter(|&id| id > 0) {
        if let Some(ref scoped) = scoped_majors
            && !scoped.contains(&mid)
        {
            laravel::abort!(403);
        }
        let Some(major) = Major::query()
            .filter(Major::id.eq(mid) & Major::is_active.eq(true))
            .first()
            .await?
        else {
            invalid!(accepted_major_id => "Jurusan tujuan tidak valid atau sedang nonaktif.");
        };
        Some(major)
    } else {
        None
    };

    let (regs, choices, waves_list, tracks_list, active_majors) = tokio::try_join!(
        Registration::query().filter(Registration::id.is_in(&ids)).get(),
        RegistrationMajorChoice::query()
            .filter(RegistrationMajorChoice::registration_id.is_in(&ids))
            .order_by(RegistrationMajorChoice::priority.asc())
            .get(),
        AdmissionWave::query().get(),
        AdmissionTrack::query().get(),
        Major::query()
            .filter(Major::is_active.eq(true))
            .order_by(Major::sort_order.asc())
            .order_by(Major::id.asc())
            .get(),
    )?;

    let wave_map: HashMap<u64, AdmissionWave> = waves_list.into_iter().map(|w| (w.id, w)).collect();
    let track_map: HashMap<u64, AdmissionTrack> = tracks_list.into_iter().map(|t| (t.id, t)).collect();
    let major_map: HashMap<u64, Major> = active_majors.iter().cloned().map(|m| (m.id, m)).collect();
    let sole_major_id = if admission_cfg.major_selection_enabled && active_majors.len() == 1 {
        Some(active_majors[0].id)
    } else {
        None
    };

    let mut choices_by_reg: HashMap<u64, Vec<u64>> = HashMap::new();
    for ch in choices {
        choices_by_reg.entry(ch.registration_id).or_default().push(ch.major_id);
    }

    let paid_reg_ids: std::collections::HashSet<u64> = if school.payment_module_enabled {
        Invoice::query()
            .filter(
                Invoice::registration_id.is_in(&ids)
                    & Invoice::purpose.eq("registration_fee")
                    & Invoice::status.eq("paid"),
            )
            .get()
            .await?
            .into_iter()
            .map(|inv| inv.registration_id)
            .collect()
    } else {
        std::collections::HashSet::new()
    };

    let mut quota_counts_by_wave: HashMap<u64, HashMap<u64, u64>> = HashMap::new();
    let mut accepted_count = 0_u64;
    let mut skipped_count = 0_u64;

    for reg in regs {
        let reg_choices = choices_by_reg.get(&reg.id);
        if let Some(ref allowed) = scoped_majors {
            let in_scope = reg_choices
                .map(|list| list.iter().any(|mid| allowed.contains(mid)))
                .unwrap_or(false);
            if !in_scope {
                skipped_count += 1;
                continue;
            }
        }

        if reg.status == "draft" && !admission_cfg.allow_accept_from_draft {
            skipped_count += 1;
            continue;
        }

        let Some(wave) = wave_map.get(&reg.wave_id) else {
            skipped_count += 1;
            continue;
        };
        let Some(track) = track_map.get(&reg.track_id) else {
            skipped_count += 1;
            continue;
        };

        if reg_actions::requires_registration_payment(&school, wave, track) && !paid_reg_ids.contains(&reg.id) {
            skipped_count += 1;
            continue;
        }

        let target_major_id = override_major
            .as_ref()
            .map(|m| m.id)
            .or_else(|| reg_choices.and_then(|list| list.first().copied()))
            .or(sole_major_id);

        if let Some(ref allowed) = scoped_majors
            && let Some(mid) = target_major_id
            && !allowed.contains(&mid)
        {
            skipped_count += 1;
            continue;
        }

        if admission_cfg.strict_quota_enforcement
            && !form.allow_over_quota
            && let Some(mid) = target_major_id
            && let Some(major) = major_map.get(&mid)
            && major.total_quota > 0
            && !matches!(reg.status.as_str(), "accepted" | "reregistered")
        {
            let counts = match quota_counts_by_wave.entry(wave.id) {
                std::collections::hash_map::Entry::Occupied(e) => e.into_mut(),
                std::collections::hash_map::Entry::Vacant(v) => {
                    let loaded = crate::http::handlers::admin::accepted::accepted_counts_by_major(wave.id).await?;
                    v.insert(loaded)
                }
            };
            let used = counts.get(&mid).copied().unwrap_or(0);
            if used >= major.total_quota as u64 {
                skipped_count += 1;
                continue;
            }
            *counts.entry(mid).or_insert(0) += 1;
        }

        let summary = match target_major_id.and_then(|mid| major_map.get(&mid)) {
            Some(m) => format!(
                "Menetapkan {} diterima massal di jurusan {} ({})",
                reg.full_name, m.code, m.name
            ),
            None => format!("Menetapkan {} diterima massal", reg.full_name),
        };

        reg_actions::finalize_acceptance(
            &school,
            wave,
            reg,
            reg_actions::AcceptRegistrationOptions {
                actor_user_id: Some(user.id),
                accepted_major_id: target_major_id,
                admin_note: form.admin_note.clone(),
                allow_over_quota: form.allow_over_quota,
                ip_address: Some(request.ip().to_string()),
                audit_action: "registration.accept_bulk",
                audit_summary: summary,
                send_whatsapp: true,
            },
        )
        .await?;

        accepted_count += 1;
    }

    let msg = if accepted_count == 0 {
        "Tidak ada pendaftar terpilih yang memenuhi syarat untuk diterima (periksa status pembayaran, kuota, atau cakupan jurusan)."
            .to_owned()
    } else if skipped_count > 0 {
        format!("Berhasil menetapkan {accepted_count} pendaftar sebagai Diterima ({skipped_count} dilewati).")
    } else {
        format!("Berhasil menetapkan {accepted_count} pendaftar sebagai Diterima.")
    };
    inertia::flash("toast", msg)?;

    Ok(Redirect::to("/admin/registrations"))
}

pub async fn save_scores(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    input: ValidRequest<SaveScoresInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    ensure_in_major_scope(&user, registration.id).await?;

    let comps = TrackScoringComponent::query()
        .filter(TrackScoringComponent::track_id.eq(registration.track_id) & TrackScoringComponent::is_active.eq(true))
        .get()
        .await?;
    let comp_map: HashMap<u64, TrackScoringComponent> = comps.into_iter().map(|c| (c.id, c)).collect();

    for entry in &form.entries {
        let Some(comp) = comp_map.get(&entry.scoring_component_id) else {
            invalid!(entries => "Komponen nilai tidak sesuai dengan jalur pendaftar ini.");
        };

        if entry.raw_value < comp.min_value || entry.raw_value > comp.max_value {
            invalid!(entries => format!(
                "Nilai '{}' harus berada di antara {} dan {}.",
                comp.label, comp.min_value, comp.max_value
            ));
        }

        let weighted = sel_actions::compute_weighted_value(&entry.raw_value, &comp.weight_percent);

        if let Some(mut existing) = RegistrationScore::query()
            .filter(
                RegistrationScore::registration_id.eq(registration.id)
                    & RegistrationScore::scoring_component_id.eq(comp.id),
            )
            .first()
            .await?
        {
            update!(existing {
                raw_value: entry.raw_value.clone(),
                weighted_value: weighted,
                notes: entry.notes.clone(),
                graded_by: Some(user.id),
            })
            .await?;
        } else {
            create!(RegistrationScore {
                registration_id: registration.id,
                scoring_component_id: comp.id,
                raw_value: entry.raw_value.clone(),
                weighted_value: weighted,
                notes: entry.notes.clone(),
                graded_by: Some(user.id),
            })
            .await?;
        }
    }

    let final_score = sel_actions::recompute_registration_score(registration.id).await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "registration.scores.update",
        "Registration",
        Some(registration.id.to_string()),
        format!(
            "Nilai seleksi {} diperbarui (skor akhir: {})",
            registration.full_name, final_score
        ),
        None,
        Some(json!({ "final_score": final_score.to_string(), "count": form.entries.len() })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!("Nilai seleksi berhasil disimpan. Skor akhir terhitung: {final_score}."),
    )?;

    Ok(Redirect::to(format!("/admin/registrations/{}", registration.id)))
}

pub async fn download_card_pdf(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    request: Request,
) -> laravel::Result<Response> {
    ensure_in_major_scope(&user, registration.id).await?;
    let origin = crate::actions::seo::resolve_request_origin(&request);
    applicant::portal::render_card_pdf_response(&registration, Some(&origin)).await
}

pub async fn download_skl_pdf(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    request: Request,
) -> laravel::Result<Response> {
    ensure_in_major_scope(&user, registration.id).await?;
    let origin = crate::actions::seo::resolve_request_origin(&request);
    applicant::portal::render_skl_pdf_response(&registration, Some(&origin)).await
}

pub async fn download_form_pdf(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    Query(query): Query<crate::actions::form_print::PdfDownloadQuery>,
    request: Request,
) -> laravel::Result<Response> {
    ensure_in_major_scope(&user, registration.id).await?;
    let as_download = query.download.as_deref() == Some("1");
    let origin = crate::actions::seo::resolve_request_origin(&request);
    applicant::portal::render_form_pdf_response(&registration, as_download, Some(&origin)).await
}

pub async fn show_form_print(
    Authenticated(user): Authenticated<User>,
    registration: Registration,
    request: Request,
) -> laravel::Result<Page> {
    ensure_in_major_scope(&user, registration.id).await?;
    let origin = crate::actions::seo::resolve_request_origin(&request);
    let sheet = crate::actions::form_print::build_filled_form_sheet(&registration, Some(&origin)).await?;
    let pdf_url = format!("/admin/registrations/{}/form.pdf?download=1", registration.id);
    let back_url = format!("/admin/registrations/{}", registration.id);
    Ok(inertia::render(
        "Print/RegistrationFormPrint",
        props! {
            sheet => sheet,
            pdfUrl => pdf_url,
            backUrl => back_url,
            backLabel => "Kembali ke Detail Pendaftar",
        },
    ))
}

pub async fn download_blank_form_pdf(
    Query(query): Query<crate::actions::form_print::PdfDownloadQuery>,
) -> laravel::Result<Response> {
    let as_download = query.download.as_deref() == Some("1");
    applicant::portal::render_blank_form_pdf_response(as_download).await
}

pub async fn show_blank_form_print() -> laravel::Result<Page> {
    let sheet = crate::actions::form_print::build_blank_form_sheet().await?;
    Ok(inertia::render(
        "Print/RegistrationFormPrint",
        props! {
            sheet => sheet,
            pdfUrl => "/admin/registrations/blank-form.pdf?download=1",
            backUrl => "/admin/registrations",
            backLabel => "Kembali ke Verifikasi Pendaftar",
        },
    ))
}

pub async fn download_document(
    Authenticated(user): Authenticated<User>,
    registration_document: RegistrationDocument,
) -> laravel::Result<FileResponse> {
    ensure_in_major_scope(&user, registration_document.registration_id).await?;
    let disk = storage::disk("local")?;
    Ok(disk
        .download(&registration_document.file_path)?
        .name(&registration_document.original_filename))
}

pub async fn reset_applicant_password(
    Authenticated(actor): Authenticated<User>,
    registration: Registration,
    input: ValidRequest<ResetApplicantPasswordInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    ensure_in_major_scope(&actor, registration.id).await?;

    let mut target = User::find_or_fail(registration.user_id).await?;
    if target.is_super_admin || target.user_type != "applicant" {
        laravel::abort!(403);
    }

    let plain_password = match form.new_password.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(custom) => {
            if custom.chars().count() < 8 {
                invalid!(new_password => "Kata sandi baru minimal 8 karakter.");
            }
            custom.to_owned()
        }
        None => {
            let suffix: String = lstr::ulid()
                .to_string()
                .chars()
                .filter(|c| c.is_ascii_alphanumeric())
                .take(6)
                .collect();
            format!("Spmb{suffix}")
        }
    };

    let hashed = hash::make(plain_password.as_str()).await?;
    update!(target { password: hashed }).await?;

    let mut wa_sent = false;
    if form.send_whatsapp {
        let school = SchoolSetting::current().await?;
        let phone = registration
            .phone_wa
            .as_deref()
            .or(target.phone.as_deref())
            .unwrap_or("");
        if school.openwa_enabled && !phone.trim().is_empty() {
            let msg = format!(
                "Halo {}, kata sandi akun Portal SPMB {} Anda telah diatur ulang oleh panitia.\n\nKata Sandi Baru: *{}*\n\nSilakan masuk menggunakan Nomor WhatsApp atau NISN Anda.",
                registration.full_name, school.school_name, plain_password
            );
            let _ = jobs::queue_whatsapp_message(
                Some("applicant_password_reset_admin"),
                phone,
                Some(&registration.full_name),
                Some(registration.id),
                msg,
            )
            .await;
            wa_sent = true;
        }
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "applicant.password_reset_by_admin",
        "User",
        Some(target.id.to_string()),
        format!(
            "Panitia {} mengatur ulang kata sandi akun pendaftar {} (Reg #{})",
            actor.name, registration.full_name, registration.id
        ),
        None,
        Some(json!({ "registration_id": registration.id, "wa_sent": wa_sent })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "reset_password_info",
        json!({
            "student_name": registration.full_name,
            "phone": registration.phone_wa.or(target.phone),
            "nisn": registration.nisn.or(target.nisn),
            "password": plain_password,
            "wa_sent": wa_sent,
        }),
    )?;
    inertia::flash(
        "toast",
        format!("Kata sandi baru untuk {} berhasil dibuat.", registration.full_name),
    )?;

    Ok(Redirect::to(format!("/admin/registrations/{}", registration.id)))
}

pub async fn destroy_draft(
    Authenticated(actor): Authenticated<User>,
    registration: Registration,
    request: Request,
) -> laravel::Result<Redirect> {
    ensure_in_major_scope(&actor, registration.id).await?;

    if registration.status != "draft" {
        invalid!(status => "Hanya pendaftaran berstatus Draft yang dapat dihapus dari antrean.");
    }

    let reg_id = registration.id;
    let student_name = registration.full_name.clone();
    let phone_wa = registration.phone_wa.clone();

    // Clean up any physical document files uploaded into this draft
    let docs = RegistrationDocument::query()
        .filter(RegistrationDocument::registration_id.eq(reg_id))
        .get()
        .await?;
    if let Ok(disk) = storage::disk("local") {
        for doc in docs {
            let _ = disk.delete(&doc.file_path).await;
        }
    }

    registration.delete().await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "registration.delete_draft",
        "Registration",
        Some(reg_id.to_string()),
        format!(
            "Panitia {} menghapus draft pendaftaran '{}' (#{reg_id})",
            actor.name, student_name
        ),
        Some(json!({ "full_name": student_name, "phone_wa": phone_wa, "status": "draft" })),
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("Draft pendaftaran '{student_name}' berhasil dihapus."))?;

    Ok(Redirect::to("/admin/registrations"))
}
