use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::db::{self, col};
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::storage::{self, FileResponse};
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::actions::{in_app_notifications, rbac};
use crate::models::{Invoice, Payment, Registration, SchoolSetting, User};

#[laravel::query]
#[derive(Clone, Default, Serialize)]
pub struct PaymentFilterQuery {
    pub status: Option<String>,
    pub q: Option<String>,
    pub per_page: Option<u64>,
    pub page: Option<u64>,
}

#[derive(Serialize)]
struct PaymentFilterAppend {
    #[serde(skip_serializing_if = "Option::is_none")]
    status: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    q: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    per_page: Option<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct VerifyPaymentInput {
    #[validate(required, max_length(24))]
    pub action: String,
    #[validate(max_length(500))]
    pub rejection_reason: Option<String>,
}

#[derive(Serialize)]
struct PaymentQueueRow {
    invoice_id: u64,
    invoice_number: String,
    purpose: String,
    amount: Decimal,
    invoice_status: String,
    registration_id: u64,
    registration_number: Option<String>,
    applicant_name: String,
    applicant_status: String,
    latest_payment_id: Option<u64>,
    external_reference: Option<String>,
    has_proof: bool,
    rejection_reason: Option<String>,
    paid_at: Option<String>,
    created_at: String,
}

async fn ensure_registration_in_scope(user: &User, registration_id: u64) -> laravel::Result<()> {
    let Some(scoped_majors) = rbac::user_scoped_major_ids(user).await? else {
        return Ok(());
    };
    let allowed = db::table("registration_major_choices")
        .filter(
            col("registration_id").eq(registration_id as i64)
                & col("major_id").is_in(scoped_majors.iter().map(|&id| id as i64).collect::<Vec<_>>()),
        )
        .exists()
        .await?;
    laravel::abort_unless(allowed, 404)?;
    Ok(())
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<PaymentFilterQuery>,
) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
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

    let mut base_query = Invoice::query();
    if let Some(ref allowed_majors) = scoped_majors {
        let major_i64: Vec<i64> = allowed_majors.iter().map(|&id| id as i64).collect();
        let scoped_reg_subquery = db::table("registration_major_choices")
            .select(["registration_id"])
            .filter(col("major_id").is_in(&major_i64));
        base_query = base_query.filter(Invoice::registration_id.is_in(scoped_reg_subquery));
    }
    if let Some(ref st) = status_clean {
        base_query = base_query.filter(Invoice::status.eq(st.as_str()));
    }
    if let Some(ref needle) = q_clean {
        let reg_subquery = db::table("registrations").select(["id"]).filter(
            col("full_name").contains(needle)
                | col("registration_number").contains(needle)
                | col("nisn").contains(needle),
        );
        base_query =
            base_query.filter(Invoice::invoice_number.contains(needle) | Invoice::registration_id.is_in(reg_subquery));
    }

    let mut paginator = base_query
        .clone()
        .order_by(Invoice::id.desc())
        .paginate(per_page)
        .page(requested_page)
        .await?;

    if paginator.items().is_empty() && paginator.total() > 0 {
        let last = paginator.last_page().max(1);
        paginator = base_query
            .order_by(Invoice::id.desc())
            .paginate(per_page)
            .page(Some(last))
            .await?;
    }

    let reg_ids: Vec<u64> = paginator.items().iter().map(|i| i.registration_id).collect();
    let inv_ids: Vec<u64> = paginator.items().iter().map(|i| i.id).collect();

    let reg_map: HashMap<u64, Registration> = if reg_ids.is_empty() {
        HashMap::new()
    } else {
        Registration::query()
            .filter(Registration::id.is_in(&reg_ids))
            .get()
            .await?
            .into_iter()
            .map(|r| (r.id, r))
            .collect()
    };

    let mut latest_payment_by_inv: HashMap<u64, Payment> = HashMap::new();
    if !inv_ids.is_empty() {
        for pay in Payment::query()
            .filter(Payment::invoice_id.is_in(&inv_ids))
            .order_by(Payment::id.asc())
            .get()
            .await?
        {
            latest_payment_by_inv.insert(pay.invoice_id, pay);
        }
    }

    let append_params = PaymentFilterAppend {
        status: status_clean.clone(),
        q: q_clean.clone(),
        per_page: (per_page != 25).then_some(per_page),
    };

    let rows = paginator
        .map(|inv| {
            let reg = reg_map.get(&inv.registration_id);
            let pay = latest_payment_by_inv.get(&inv.id);
            PaymentQueueRow {
                invoice_id: inv.id,
                invoice_number: inv.invoice_number,
                purpose: inv.purpose,
                amount: inv.amount,
                invoice_status: inv.status,
                registration_id: inv.registration_id,
                registration_number: reg.and_then(|r| r.registration_number.clone()),
                applicant_name: reg.map(|r| r.full_name.clone()).unwrap_or_else(|| "—".to_owned()),
                applicant_status: reg.map(|r| r.status.clone()).unwrap_or_else(|| "—".to_owned()),
                latest_payment_id: pay.map(|p| p.id),
                external_reference: pay.and_then(|p| p.external_reference.clone()),
                has_proof: pay.and_then(|p| p.proof_file_path.as_ref()).is_some(),
                rejection_reason: pay.and_then(|p| p.rejection_reason.clone()),
                paid_at: inv.paid_at.map(|t| t.to_string()),
                created_at: inv.created_at.to_string(),
            }
        })
        .appends(&append_params);

    Ok(inertia::render(
        "Admin/Payments/Index",
        props! {
            paymentModuleEnabled => school.payment_module_enabled,
            rows => rows,
            statusFilter => status_clean.unwrap_or_else(|| "all".to_owned()),
            filters => json!({
                "status": filter.status.unwrap_or_else(|| "all".to_owned()),
                "q": q_clean.unwrap_or_default(),
                "per_page": per_page,
            }),
        },
    ))
}

pub async fn download_proof(
    Authenticated(user): Authenticated<User>,
    payment: Payment,
) -> laravel::Result<FileResponse> {
    let invoice = Invoice::find_or_fail(payment.invoice_id).await?;
    ensure_registration_in_scope(&user, invoice.registration_id).await?;

    let Some(path) = payment.proof_file_path else {
        laravel::abort!(404);
    };

    let disk = storage::disk("local")?;
    Ok(disk.download(&path)?.name(format!("bukti-pembayaran-{}", payment.id)))
}

pub async fn verify(
    Authenticated(user): Authenticated<User>,
    mut payment: Payment,
    input: ValidRequest<VerifyPaymentInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let mut invoice = Invoice::find_or_fail(payment.invoice_id).await?;
    ensure_registration_in_scope(&user, invoice.registration_id).await?;
    let mut registration = Registration::find_or_fail(invoice.registration_id).await?;

    match form.action.as_str() {
        "approve" => {
            let now = laravel::now();
            update!(payment {
                verified_by: Some(user.id),
                verified_at: Some(now.clone()),
                rejection_reason: None,
            })
            .await?;

            update!(invoice {
                status: "paid".to_owned(),
                paid_at: Some(now),
            })
            .await?;

            if registration.status == "pending_payment" {
                update!(registration {
                    status: "submitted".to_owned(),
                })
                .await?;
            }

            let _ = rbac::record_audit(
                Some(user.id),
                "payment.approve",
                "Payment",
                Some(payment.id.to_string()),
                format!(
                    "Pembayaran {} disetujui lunas untuk {}",
                    invoice.invoice_number, registration.full_name
                ),
                None,
                Some(json!({ "invoice_status": "paid", "registration_status": registration.status })),
                Some(request.ip().to_string()),
            )
            .await;

            let _ = in_app_notifications::notify_applicant(in_app_notifications::ApplicantNotificationInput {
                user_id: registration.user_id,
                category: "payment_approved",
                severity: "success",
                title: "Pembayaran Disetujui Lunas".to_owned(),
                body: format!(
                    "Tagihan {} telah dikonfirmasi lunas. Formulir Anda masuk antrean verifikasi panitia.",
                    invoice.invoice_number
                ),
                action_url: Some("/portal".to_owned()),
                entity_type: Some("Payment"),
                entity_id: Some(payment.id),
            })
            .await;

            inertia::flash(
                "toast",
                "Pembayaran disetujui lunas! Pendaftar otomatis masuk antrean verifikasi panitia.",
            )?;
        }
        "reject" => {
            let reason = form.rejection_reason.as_deref().unwrap_or("").trim().to_owned();
            if reason.is_empty() {
                invalid!(rejection_reason => "Alasan penolakan bukti pembayaran wajib diisi.");
            }

            update!(payment {
                verified_by: Some(user.id),
                verified_at: None,
                rejection_reason: Some(reason.clone()),
            })
            .await?;

            update!(invoice {
                status: "unpaid".to_owned(),
                paid_at: None,
            })
            .await?;

            let _ = rbac::record_audit(
                Some(user.id),
                "payment.reject",
                "Payment",
                Some(payment.id.to_string()),
                format!("Bukti pembayaran {} ditolak: {}", invoice.invoice_number, reason),
                None,
                Some(json!({ "invoice_status": "unpaid", "reason": reason })),
                Some(request.ip().to_string()),
            )
            .await;

            let _ = in_app_notifications::notify_applicant(in_app_notifications::ApplicantNotificationInput {
                user_id: registration.user_id,
                category: "payment_rejected",
                severity: "danger",
                title: "Bukti Pembayaran Ditolak".to_owned(),
                body: format!(
                    "Bukti transfer tagihan {} ditolak: {reason}. Silakan unggah ulang bukti yang valid.",
                    invoice.invoice_number
                ),
                action_url: Some("/portal".to_owned()),
                entity_type: Some("Payment"),
                entity_id: Some(payment.id),
            })
            .await;

            inertia::flash(
                "toast",
                "Bukti pembayaran ditolak. Pendaftar dapat mengunggah ulang bukti transfer.",
            )?;
        }
        _ => invalid!(action => "Aksi verifikasi pembayaran tidak dikenali."),
    }

    Ok(redirect!(index))
}
