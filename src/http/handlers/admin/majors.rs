use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::rbac;
use crate::models::{Major, User};

#[laravel::input]
#[validate(authenticated)]
pub struct MajorInput {
    #[transform(uppercase)]
    #[validate(required, max_length(32))]
    pub code: String,
    #[validate(required, max_length(150))]
    pub name: String,
    #[validate(max_length(500))]
    pub description: Option<String>,
    #[validate(min_value(0), max_value(10000))]
    pub total_quota: i32,
    #[serde(default = "default_true")]
    pub is_active: bool,
    #[serde(default)]
    pub sort_order: i32,
}

fn default_true() -> bool {
    true
}

pub async fn index() -> laravel::Result<Page> {
    let majors = Major::query()
        .order_by(Major::sort_order.asc())
        .order_by(Major::id.asc())
        .get()
        .await?;

    Ok(inertia::render("Admin/Majors/Index", props! { majors }))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<MajorInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let exists = Major::query().filter(Major::code.eq(&form.code)).exists().await?;
    if exists {
        invalid!(code => "Kode jurusan sudah terdaftar.");
    }

    let major = create!(Major {
        code: form.code.clone(),
        name: form.name.clone(),
        description: form.description.clone(),
        total_quota: form.total_quota,
        is_active: form.is_active,
        sort_order: form.sort_order,
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "majors.create",
        "Major",
        Some(major.id.to_string()),
        format!("Menambahkan jurusan {} ({})", major.name, major.code),
        None,
        Some(json!({ "code": major.code, "total_quota": major.total_quota })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Jurusan berhasil ditambahkan.")?;

    Ok(redirect!(index))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut major: Major,
    input: ValidRequest<MajorInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let duplicate = Major::query()
        .filter(Major::code.eq(&form.code) & Major::id.ne(major.id))
        .exists()
        .await?;
    if duplicate {
        invalid!(code => "Kode jurusan sudah digunakan jurusan lain.");
    }

    let before = json!({
        "code": major.code,
        "name": major.name,
        "total_quota": major.total_quota,
        "is_active": major.is_active,
    });

    update!(major {
        code: form.code.clone(),
        name: form.name.clone(),
        description: form.description.clone(),
        total_quota: form.total_quota,
        is_active: form.is_active,
        sort_order: form.sort_order,
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "majors.update",
        "Major",
        Some(major.id.to_string()),
        format!("Memperbarui jurusan {} ({})", major.name, major.code),
        Some(before),
        Some(json!({
            "code": major.code,
            "name": major.name,
            "total_quota": major.total_quota,
            "is_active": major.is_active,
        })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Data jurusan berhasil diperbarui.")?;

    Ok(redirect!(index))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<User>,
    major: Major,
    request: Request,
) -> laravel::Result<Redirect> {
    let id = major.id;
    let code = major.code.clone();
    let name = major.name.clone();
    major.delete().await?;

    rbac::record_audit(
        Some(actor.id),
        "majors.delete",
        "Major",
        Some(id.to_string()),
        format!("Menghapus jurusan {} ({})", name, code),
        Some(json!({ "code": code, "name": name })),
        None,
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Jurusan berhasil dihapus.")?;

    Ok(redirect!(index))
}
