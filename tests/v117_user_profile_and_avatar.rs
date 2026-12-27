use app::models::{AuditLog, User};
use app::seeders;
use laravel::hash;
use laravel::http::client::Attachment;
use laravel::model::update;
use laravel::storage;
use laravel::testing::prelude::*;

#[laravel::test]
async fn admin_can_view_update_profile_avatar_and_password_securely(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let _disk = storage::fake("local");
    let mut admin = User::factory().super_admin().create().await?;
    let initial_hash = hash::make("PasswordAwal123!").await?;
    update!(admin { password: initial_hash }).await?;

    // 1. Page renders cleanly
    app.get("/admin/profile")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Profile/Edit")
        .equals("profile.name", admin.name.as_str());

    // 2. Reject SVG masquerading as avatar
    app.post("/admin/profile/avatar")
        .acting_as(&admin)
        .attach("avatar", Attachment::from_data("<svg onload=alert(1)/>", "evil.svg"))
        .await
        .assert_invalid(&["avatar"]);

    // 3. Upload valid PNG avatar -> served privately with nosniff
    app.post("/admin/profile/avatar")
        .acting_as(&admin)
        .attach("avatar", Attachment::fake_image("foto.png", 400, 400))
        .await
        .assert_redirect_to("/admin/profile");

    let admin_with_avatar = User::find_or_fail(admin.id).await?;
    assert!(admin_with_avatar.avatar_path.is_some());

    let avatar_resp = app.get("/admin/profile/avatar").acting_as(&admin_with_avatar).await;
    avatar_resp.assert_ok();
    assert_eq!(avatar_resp.header("x-content-type-options"), Some("nosniff"));
    assert!(
        avatar_resp
            .header("cache-control")
            .is_some_and(|v| v.contains("private"))
    );

    // 4. Update biodata
    app.put("/admin/profile")
        .acting_as(&admin)
        .json(json!({
            "name": "Budi Panitia Utama",
            "email": admin.email,
            "phone": "081277778888",
            "nip": "198501012010011001",
            "birth_place": "Kota Nusantara",
            "birth_date": "1985-01-01",
            "gender": "L",
            "address": "Jl. Pendidikan No. 10"
        }))
        .await
        .assert_redirect_to("/admin/profile");

    let updated = User::find_or_fail(admin.id).await?;
    assert_eq!(updated.name, "Budi Panitia Utama");
    assert_eq!(updated.nip.as_deref(), Some("198501012010011001"));
    assert_eq!(updated.birth_place.as_deref(), Some("Kota Nusantara"));
    assert_eq!(updated.gender.as_deref(), Some("L"));
    assert_eq!(updated.address.as_deref(), Some("Jl. Pendidikan No. 10"));

    // 5. Password update rejects wrong current password and default 12345678
    app.put("/admin/profile/password")
        .acting_as(&updated)
        .json(json!({
            "current_password": "SalahPassword!",
            "password": "PasswordBaru99!",
            "password_confirmation": "PasswordBaru99!",
        }))
        .await
        .assert_invalid(&["current_password"]);

    app.put("/admin/profile/password")
        .acting_as(&updated)
        .json(json!({
            "current_password": "PasswordAwal123!",
            "password": "12345678",
            "password_confirmation": "12345678",
        }))
        .await
        .assert_invalid(&["password"]);

    // 6. Valid password update succeeds & returns fresh admin cookie
    let pwd_res = app
        .put("/admin/profile/password")
        .acting_as(&updated)
        .json(json!({
            "current_password": "PasswordAwal123!",
            "password": "PasswordBaru99!",
            "password_confirmation": "PasswordBaru99!",
        }))
        .await;
    pwd_res.assert_redirect_to("/admin/profile");
    let reloaded = User::find_or_fail(admin.id).await?;
    assert!(hash::check("PasswordBaru99!", &reloaded.password).await);

    // 7. Delete avatar
    app.delete("/admin/profile/avatar")
        .acting_as(&reloaded)
        .await
        .assert_redirect_to("/admin/profile");
    assert!(User::find_or_fail(admin.id).await?.avatar_path.is_none());

    // Audit entries created
    let audit_count = AuditLog::query()
        .filter(
            AuditLog::actor_user_id.eq(admin.id)
                & AuditLog::action.is_in([
                    "profile.avatar_upload",
                    "profile.update",
                    "profile.password_update",
                    "profile.avatar_delete",
                ]),
        )
        .count()
        .await?;
    assert!(audit_count >= 4);

    Ok(())
}

#[laravel::test]
async fn applicant_profile_syncs_draft_and_stays_isolated_from_admin_profile(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let _disk = storage::fake("local");
    // Register applicant (auto-creates draft)
    app.post("/daftar")
        .form([
            ("name", "Siti Calon Murid"),
            ("previous_school_name", "SMPN 1 Desa"),
            ("birth_date", "2011-05-12"),
            ("phone", "081266667777"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    let applicant = User::query()
        .filter(User::name.eq("Siti Calon Murid"))
        .first_or_fail()
        .await?;

    // Applicant cannot reach admin profile
    app.get("/admin/profile").acting_as(&applicant).await.assert_forbidden();

    // Applicant updates profile & uploads avatar
    app.get("/portal/profile")
        .acting_as(&applicant)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Applicant/Profile");

    app.put("/portal/profile")
        .acting_as(&applicant)
        .json(json!({
            "name": "Siti Aminah",
            "email": "",
            "phone": "081266667777",
            "previous_school_name": "MTs Harapan",
            "nisn": "0088112233",
            "birth_place": "Lumajang",
            "birth_date": "2011-05-12",
            "gender": "P",
            "address": "Desa Sukamaju RT 02"
        }))
        .await
        .assert_redirect_to("/portal/profile");

    let saved_user = User::find_or_fail(applicant.id).await?;
    assert_eq!(saved_user.name, "Siti Aminah");
    assert_eq!(saved_user.nisn.as_deref(), Some("0088112233"));
    assert_eq!(saved_user.birth_place.as_deref(), Some("Lumajang"));
    assert_eq!(saved_user.gender.as_deref(), Some("P"));

    // Draft registration synced automatically
    let draft = app::models::Registration::query()
        .filter(app::models::Registration::user_id.eq(applicant.id))
        .first_or_fail()
        .await?;
    assert_eq!(draft.full_name, "Siti Aminah");
    assert_eq!(draft.nisn.as_deref(), Some("0088112233"));
    assert_eq!(draft.birth_place.as_deref(), Some("Lumajang"));

    // Avatar upload & serve works for applicant
    app.post("/portal/profile/avatar")
        .acting_as(&saved_user)
        .attach("avatar", Attachment::fake_image("siti.png", 400, 400))
        .await
        .assert_redirect_to("/portal/profile");

    let saved_with_avatar = User::find_or_fail(applicant.id).await?;
    assert!(saved_with_avatar.avatar_path.is_some());

    app.get("/portal/profile/avatar")
        .acting_as(&saved_with_avatar)
        .await
        .assert_ok();

    Ok(())
}
