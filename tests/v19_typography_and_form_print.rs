use app::models::{
    AdmissionTrack, AdmissionWave, FormField, Major, PortalContent, Registration, RegistrationMajorChoice, Role,
    SchoolSetting, User, UserRole,
};
use app::seeders;
use laravel::http::client::Attachment;
use laravel::model::create;
use laravel::storage;
use laravel::testing::prelude::*;
use serde_json::json;

fn valid_1x1_png() -> Vec<u8> {
    vec![
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00,
        0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xDE, 0x00, 0x00, 0x00,
        0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0xF8, 0xCF, 0xC0, 0x00, 0x00, 0x03, 0x01, 0x01, 0x00, 0x18,
        0xDD, 0x8D, 0xB0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
    ]
}

fn minimal_woff2_bytes() -> Vec<u8> {
    let mut bytes = b"wOF2".to_vec();
    bytes.extend_from_slice(&[0u8; 44]);
    bytes
}

#[laravel::test]
async fn portal_typography_full_settings_custom_font_upload_and_auth_sync(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let _disk = storage::fake("local")?;
    let admin = User::factory().super_admin().create().await?;

    // 1. Reject invalid font payload (SVG/HTML spoof)
    app.post("/admin/portal-manager/fonts")
        .acting_as(&admin)
        .form([("slot", "heading")])
        .attach(
            "file",
            Attachment::from_data(b"<svg onload=alert(1)></svg>".to_vec(), "fake.woff2"),
        )
        .await
        .assert_invalid(&["file"]);

    // 2. Upload valid WOFF2 custom heading font
    app.post("/admin/portal-manager/fonts")
        .acting_as(&admin)
        .form([("slot", "heading")])
        .attach(
            "file",
            Attachment::from_data(minimal_woff2_bytes(), "SchoolDisplay.woff2"),
        )
        .await
        .assert_redirect_to("/admin/portal-manager");

    let served_font = app.get("/branding/portal-font/heading").await;
    served_font.assert_ok();
    assert_eq!(served_font.header("content-type"), Some("font/woff2"));
    assert_eq!(served_font.header("x-content-type-options"), Some("nosniff"));

    // 3. Save full typography settings (Montserrat/Nunito/sizes/weight/line-height/auth sync)
    app.put("/admin/portal-manager")
        .acting_as(&admin)
        .json(json!({
            "announcement_banner_enabled": false,
            "show_stats_strip": true,
            "show_waves_section": true,
            "show_quotas_section": true,
            "show_tracks_section": true,
            "show_flow_section": true,
            "show_faq_section": true,
            "body_font_family": "nunito",
            "heading_font_family": "montserrat",
            "body_font_size_px": 15,
            "heading_scale_percent": 115,
            "heading_weight": 700,
            "line_height": "relaxed",
            "heading_letter_spacing": "normal",
            "apply_to_auth_pages": true,
            "flow_steps": [],
            "highlights": [],
            "faq_items": []
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let saved = PortalContent::current().await?;
    let typo = saved.effective_typography();
    assert_eq!(typo.body_font_family, "nunito");
    assert_eq!(typo.heading_font_family, "montserrat");
    assert_eq!(typo.body_font_size_px, 15);
    assert_eq!(typo.heading_scale_percent, 115);
    assert_eq!(typo.heading_weight, 700);
    assert_eq!(typo.line_height, "relaxed");
    assert_eq!(typo.heading_letter_spacing, "normal");

    // 4. Public pages & Auth pages expose safe typography view (never raw storage paths)
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Welcome")
        .equals("portalChrome.typography.body_font_family", "nunito")
        .equals("portalChrome.typography.heading_font_family", "montserrat")
        .equals("portalChrome.typography.body_font_size_px", 15)
        .missing("portalChrome.typography.custom_heading_font_path");

    app.get("/daftar")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Register")
        .equals("authContext.portal_typography.heading_font_family", "montserrat")
        .equals("authContext.portal_typography.apply_to_auth_pages", true);

    app.get("/login")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Login")
        .equals("authContext.portal_typography.body_font_family", "nunito");

    // 5. Delete custom heading font cleanly
    app.delete("/admin/portal-manager/fonts/heading")
        .acting_as(&admin)
        .await
        .assert_redirect_to("/admin/portal-manager");

    app.get("/branding/portal-font/heading").await.assert_not_found();

    Ok(())
}

#[laravel::test]
async fn print_form_kop_logo_customization_filled_blank_pdf_and_rbac_scoping(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let _disk = storage::fake("local")?;

    let admin = User::factory().super_admin().create().await?;
    let applicant_a = User::factory().create().await?;
    let applicant_b = User::factory().create().await?;

    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;
    let majors = Major::query().order_by(Major::id.asc()).get().await?;
    let major_a = &majors[0];
    let major_b = &majors[1];

    // Add a custom form field to verify dynamic sync on both filled & blank prints
    app.post("/admin/form-fields")
        .acting_as(&admin)
        .json(json!({
            "section": "tambahan",
            "field_key": "ukuran_seragam",
            "label": "Ukuran Seragam Sekolah",
            "field_type": "select",
            "column_width": "third",
            "options": [
                { "value": "m", "label": "M" },
                { "value": "l", "label": "L" }
            ],
            "is_visible": true,
            "is_required": false
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    // Hide a non-locked field (religion) and verify print sheet omits it
    let religion = FormField::query()
        .filter(FormField::field_key.eq("religion"))
        .first_or_fail()
        .await?;
    app.put(format!("/admin/form-fields/{}", religion.id))
        .acting_as(&admin)
        .json(json!({
            "section": "biodata",
            "label": "Agama",
            "field_type": "select",
            "is_visible": false,
            "is_required": false
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    // 1. Reject SVG upload on print Kop asset
    app.post("/admin/form-fields/print-assets")
        .acting_as(&admin)
        .form([("slot", "kop_right")])
        .attach("file", Attachment::from_data("<svg></svg>", "bad.svg"))
        .await
        .assert_invalid(&["file"]);

    // 2. Upload valid PNG custom right logo
    app.post("/admin/form-fields/print-assets")
        .acting_as(&admin)
        .form([("slot", "kop_right")])
        .attach("file", Attachment::from_data(valid_1x1_png(), "emblem.png"))
        .await
        .assert_redirect_to("/admin/form-fields");

    let served_kop = app.get("/branding/print-asset/kop_right").await;
    served_kop.assert_ok();
    assert_eq!(served_kop.header("content-type"), Some("image/png"));

    // 3. Public blank form is 404 by default
    app.get("/formulir-kosong.pdf").await.assert_not_found();
    app.get("/formulir-kosong").await.assert_not_found();

    // 4. Save PrintFormConfig (F4, compact, double divider, 2 logos, enable public blank form)
    app.put("/admin/form-fields/print-settings")
        .acting_as(&admin)
        .json(json!({
            "kop_mode": "standard",
            "kop_align": "center",
            "kop_divider_style": "double",
            "kop_line_1": "YAYASAN PENDIDIKAN NUSANTARA",
            "kop_line_2": "SMK TELADAN MANDIRI",
            "kop_line_3": "Terakreditasi A | NPSN 12345678",
            "kop_line_4": "Jl. Pendidikan No. 10 | Telp 021-5550123",
            "kop_left_logo_source": "school",
            "kop_right_logo_source": "custom",
            "kop_logo_size_px": 56,
            "paper_size": "f4",
            "layout_density": "compact",
            "print_form_title": "FORMULIR PENDAFTARAN RESMI SPMB",
            "show_photo_box": true,
            "show_qr_code": true,
            "show_document_checklist": true,
            "show_declaration": true,
            "show_signature_block": true,
            "signature_columns": 3,
            "signature_city": "Bandung",
            "allow_public_blank_form": true
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    let school = SchoolSetting::current().await?;
    let pcfg = school.effective_print_form_config();
    assert_eq!(pcfg.paper_size, "f4");
    assert_eq!(pcfg.kop_right_logo_source, "custom");
    assert!(pcfg.allow_public_blank_form);

    // 5. Blank form PDF & Print View work (Admin & now-enabled Public) without leaking storage paths
    let blank_pdf = app
        .get("/admin/form-fields/blank-form.pdf?download=1")
        .acting_as(&admin)
        .await;
    blank_pdf.assert_ok();
    assert_eq!(blank_pdf.header("content-type"), Some("application/pdf"));
    assert!(blank_pdf.bytes().starts_with(b"%PDF-"));
    let blank_pdf_text = String::from_utf8_lossy(&blank_pdf.bytes()).into_owned();
    assert!(
        !blank_pdf_text.contains("FORMULIR KOSONG"),
        "Printed PDF must not display the label FORMULIR KOSONG"
    );

    app.get("/admin/registrations/blank-form-print")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Print/RegistrationFormPrint")
        .equals("sheet.is_blank", true)
        .equals("sheet.print_config.paper_size", "f4")
        .missing("sheet.print_config.kop_right_custom_path");

    let pub_blank = app.get("/formulir-kosong.pdf").await;
    pub_blank.assert_ok();
    assert_eq!(pub_blank.header("content-type"), Some("application/pdf"));
    assert!(pub_blank.bytes().starts_with(b"%PDF-"));

    // 6. Create registration for Applicant A in Major A
    let reg = create!(Registration {
        qr_token: "v19printformtoken1234567890abcdef12345678".to_owned(),
        user_id: applicant_a.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("SPMB-2026-00101".to_owned()),
        status: "submitted".to_owned(),
        full_name: "Dewi Kartika".to_owned(),
        nisn: Some("0088776655".to_owned()),
        previous_school_name: Some("SMP Harapan Bangsa".to_owned()),
        custom_fields_json: Some(json!({ "ukuran_seragam": "l" })),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: reg.id,
        major_id: major_a.id,
        priority: 1,
    })
    .await?;

    // Owner can view print page & download PDF
    app.get(format!("/portal/registrations/{}/form-print", reg.id))
        .acting_as(&applicant_a)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Print/RegistrationFormPrint")
        .equals("sheet.is_blank", false)
        .equals("sheet.registration_number", "SPMB-2026-00101");

    let filled_pdf = app
        .get(format!("/portal/registrations/{}/form.pdf?download=1", reg.id))
        .acting_as(&applicant_a)
        .await;
    filled_pdf.assert_ok();
    assert_eq!(filled_pdf.header("content-type"), Some("application/pdf"));
    assert!(filled_pdf.bytes().starts_with(b"%PDF-"));

    // Another applicant gets 404 (ownership isolation)
    app.get(format!("/portal/registrations/{}/form.pdf", reg.id))
        .acting_as(&applicant_b)
        .await
        .assert_not_found();

    // Admin major scoping: operator scoped to Major B gets 403 for Major A's form
    let scoped_role = Role::query()
        .filter(Role::slug.eq("operator_jurusan"))
        .first_or_fail()
        .await?;
    let op_b = User::factory().admin().create().await?;
    create!(UserRole {
        user_id: op_b.id,
        role_id: scoped_role.id,
        scoped_major_id: Some(major_b.id as i64),
    })
    .await?;

    app.get(format!("/admin/registrations/{}/form.pdf", reg.id))
        .acting_as(&op_b)
        .await
        .assert_not_found();

    let admin_pdf = app
        .get(format!("/admin/registrations/{}/form.pdf", reg.id))
        .acting_as(&admin)
        .await;
    admin_pdf.assert_ok();
    assert_eq!(admin_pdf.header("content-type"), Some("application/pdf"));

    // 7. Multi-page PDF stress test: adding 90 extra visible fields overflows even F4 compact into multi-page PDF
    for i in 1..=90 {
        create!(FormField {
            section: "tambahan".to_owned(),
            field_key: format!("extra_print_field_{i}"),
            label: format!("Keterangan Tambahan Nomor {i}"),
            field_type: "text".to_owned(),
            column_width: "half".to_owned(),
            is_system: false,
            is_locked: false,
            is_required: false,
            is_visible: true,
            sort_order: 200 + i,
        })
        .await?;
    }
    let multi_pdf = app.get("/admin/form-fields/blank-form.pdf").acting_as(&admin).await;
    multi_pdf.assert_ok();
    let pdf_str = String::from_utf8_lossy(&multi_pdf.bytes()).into_owned();
    assert!(
        pdf_str.contains("/Count 2") || pdf_str.contains("/Count 3"),
        "Expected multi-page PDF when 90 extra custom fields are active"
    );

    Ok(())
}
