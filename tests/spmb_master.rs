use app::actions::rbac;
use app::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, AuditLog, Major, TrackDocumentRequirement, TrackMajorQuota,
    TrackScoringComponent, User,
};
use app::seeders;
use laravel::numeric::Decimal;
use laravel::testing::prelude::*;

#[laravel::test]
async fn verifikator_is_blocked_from_master_spmb_configuration(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let verifikator = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(verifikator.id, "verifikator", None).await?;

    app.get("/admin/academic")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();
    app.get("/admin/majors")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();
    app.get("/admin/tracks")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();
    app.get("/admin/quotas")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn admin_spmb_can_manage_academic_years_waves_majors_tracks_and_quota_matrix(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let admin = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(admin.id, "admin_spmb", None).await?;

    // 1. Create active academic year
    app.post("/admin/academic-years")
        .acting_as(&admin)
        .json(json!({
            "name": "2028/2029",
            "is_active": true,
            "description": "Tahun Ajaran Uji"
        }))
        .await
        .assert_redirect_to("/admin/academic");

    let year = AcademicYear::query()
        .filter(AcademicYear::name.eq("2028/2029"))
        .first_or_fail()
        .await?;
    assert!(year.is_active);

    // 2. Active academic year cannot be deleted
    app.delete(format!("/admin/academic-years/{}", year.id))
        .acting_as(&admin)
        .await
        .assert_invalid(&["name"]);

    // 3. Create wave with default FREE (Rp 0)
    app.post("/admin/waves")
        .acting_as(&admin)
        .json(json!({
            "academic_year_id": year.id,
            "code": "GEL-TEST",
            "name": "Gelombang Uji Gratis",
            "registration_start_date": "2028-06-01",
            "registration_end_date": "2028-06-30",
            "announcement_date": "2028-07-05",
            "is_paid_registration": false,
            "registration_fee": "250000.00",
            "is_paid_reregistration": false,
            "status": "open"
        }))
        .await
        .assert_redirect_to("/admin/academic");

    let wave = AdmissionWave::query()
        .filter(AdmissionWave::code.eq("GEL-TEST"))
        .first_or_fail()
        .await?;
    assert!(!wave.is_paid_registration);
    let zero: Decimal = "0.00".parse()?;
    assert_eq!(wave.registration_fee, zero);

    // 4. Reject invalid date range (end < start)
    app.post("/admin/waves")
        .acting_as(&admin)
        .json(json!({
            "academic_year_id": year.id,
            "code": "GEL-BAD",
            "name": "Gelombang Salah Tanggal",
            "registration_start_date": "2028-06-30",
            "registration_end_date": "2028-06-01",
            "status": "draft"
        }))
        .await
        .assert_invalid(&["registration_end_date"]);

    // 5. Create major
    app.post("/admin/majors")
        .acting_as(&admin)
        .json(json!({
            "code": "TJKT",
            "name": "Teknik Jaringan Komputer dan Telekomunikasi",
            "description": "Konsentrasi jaringan modern",
            "total_quota": 72,
            "is_active": true,
            "sort_order": 1
        }))
        .await
        .assert_redirect_to("/admin/majors");

    let major = Major::query().filter(Major::code.eq("TJKT")).first_or_fail().await?;
    assert_eq!(major.total_quota, 72);

    // 6. Create dynamic custom track + document requirement + scoring component
    app.post("/admin/tracks")
        .acting_as(&admin)
        .json(json!({
            "academic_year_id": year.id,
            "code": "BEASISWA",
            "name": "Jalur Beasiswa Unggulan",
            "description": "Bebas biaya untuk siswa berprestasi",
            "max_major_choices": 2,
            "allow_second_choice_spillover": true,
            "is_free_override": true,
            "is_active": true,
            "sort_order": 1
        }))
        .await
        .assert_redirect();

    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::code.eq("BEASISWA"))
        .first_or_fail()
        .await?;
    assert!(track.is_free_override);

    app.post(format!("/admin/tracks/{}/documents", track.id))
        .acting_as(&admin)
        .json(json!({
            "code": "PIAGAM",
            "label": "Scan Piagam Juara",
            "is_required": true,
            "allowed_mimes": "pdf,jpg,png",
            "max_size_kb": 2048,
            "sort_order": 1
        }))
        .await
        .assert_redirect();

    assert!(
        TrackDocumentRequirement::query()
            .filter(TrackDocumentRequirement::track_id.eq(track.id) & TrackDocumentRequirement::code.eq("PIAGAM"))
            .exists()
            .await?
    );

    app.post(format!("/admin/tracks/{}/scoring", track.id))
        .acting_as(&admin)
        .json(json!({
            "code": "RAPOR",
            "label": "Nilai Rapor",
            "input_source": "committee_input",
            "weight_percent": "100.00",
            "min_value": "0.00",
            "max_value": "100.00",
            "tie_breaker_priority": 1,
            "is_active": true
        }))
        .await
        .assert_redirect();

    assert!(
        TrackScoringComponent::query()
            .filter(TrackScoringComponent::track_id.eq(track.id) & TrackScoringComponent::code.eq("RAPOR"))
            .exists()
            .await?
    );

    // 7. Sync quota matrix cell
    app.put("/admin/quotas")
        .acting_as(&admin)
        .json(json!({
            "wave_id": wave.id,
            "entries": [
                { "track_id": track.id, "major_id": major.id, "quota": 36 }
            ]
        }))
        .await
        .assert_redirect();

    let quota = TrackMajorQuota::query()
        .filter(
            TrackMajorQuota::wave_id.eq(wave.id)
                & TrackMajorQuota::track_id.eq(track.id)
                & TrackMajorQuota::major_id.eq(major.id),
        )
        .first_or_fail()
        .await?;
    assert_eq!(quota.quota, 36);

    // Verify audit logs recorded
    assert!(AuditLog::query().count().await? >= 6);

    Ok(())
}

#[laravel::test]
async fn public_portal_renders_live_spmb_master_data_and_status_pages(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Welcome")
        .has("activeYear")
        .has("waves")
        .has("majors")
        .has("tracks")
        .has("quotas");

    app.get("/cek-status?q=SPMB-0001")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/CheckStatus");

    app.get("/verifikasi/sample-hmac-token")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/VerifyQr");

    Ok(())
}
