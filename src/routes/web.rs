use laravel::auth::Authenticate;
use laravel::head::Head;
use laravel::http::middleware::{LimitUploads, Throttle, Timeout};
use laravel::prelude::*;

use crate::http::handlers::{
    admin, applicant, auth, branding, initial_setup, notifications, preferences, profile, public_portal, welcome,
};
use crate::http::middleware::{
    redirect_if_admin_authenticated, redirect_if_applicant_authenticated, require_admin_auth, require_any_permission,
    require_applicant_auth, require_permission, require_setup_pending,
};
use crate::support::admin_auth;

pub fn routes(route: &mut Router) {
    // One-time initial Super Admin setup (auto-locks permanently once the first Super Admin exists)
    route.with_head(Head::new().hidden_from_robots()).group(|route| {
        route.get("/setup", initial_setup::show);
        route
            .post("/setup", initial_setup::store)
            .middleware((require_setup_pending, Throttle::per_minute(10)));
    });

    route.get("/", welcome::show);
    route
        .get("/robots.txt", public_portal::robots_txt)
        .middleware(Throttle::per_minute(60));
    route
        .get("/sitemap.xml", public_portal::sitemap_xml)
        .middleware(Throttle::per_minute(60));
    route.get("/branding/og-image", branding::show_og_image);
    route.get("/branding/slide/{portal_slide}", branding::show_slide);
    route.get("/branding/banner/{portal_banner}", branding::show_banner);
    route.get("/branding/portal-font/{slot}", branding::show_portal_font);
    route.get("/branding/print-asset/{slot}", branding::show_print_asset);
    route.get("/branding/{kind}", branding::show);
    route
        .get("/formulir-kosong.pdf", public_portal::download_blank_form_pdf)
        .middleware(Throttle::per_minute(30));
    route
        .get("/formulir-kosong", public_portal::show_blank_form_print)
        .middleware(Throttle::per_minute(30));
    route
        .get("/cek-status", public_portal::check_status)
        .middleware(Throttle::per_minute(30));
    route
        .get("/verifikasi/{token}", public_portal::verify_qr)
        .middleware(Throttle::per_minute(60));

    // Public Applicant guest routes (isolated from Admin cookie so Admins can test /daftar & /login)
    route.middleware(redirect_if_applicant_authenticated).group(|route| {
        route.get("/login", auth::show_login);
        route.post("/login", auth::login).middleware(Throttle::per_minute(30));
        route
            .post("/login/select-account", auth::select_applicant_account)
            .middleware(Throttle::per_minute(20));
        route
            .post("/login/whatsapp/request", auth::request_wa_login_otp)
            .middleware(Throttle::per_minute(10));
        route
            .post("/login/whatsapp/verify", auth::verify_wa_login_otp)
            .middleware(Throttle::per_minute(15));
        route.get("/daftar", auth::show_register);
        route
            .post("/daftar", auth::register)
            .middleware(Throttle::per_minute(10));
        route.get("/lupa-sandi", auth::show_forgot_password);
        route
            .post("/lupa-sandi/request", auth::request_password_reset_otp)
            .middleware(Throttle::per_minute(10));
        route
            .post("/lupa-sandi/reset", auth::reset_password_with_otp)
            .middleware(Throttle::per_minute(15));
        route
            .post("/lupa-sandi/select-account", auth::select_password_reset_account)
            .middleware(Throttle::per_minute(15));
    });

    // Private Admin / Committee authentication route (never linked from public portal)
    route
        .with_head(Head::new().hidden_from_robots())
        .middleware(redirect_if_admin_authenticated)
        .group(|route| {
            route.get("/panitia", async || Redirect::to(admin_auth::ADMIN_LOGIN_PATH));
            route.get(admin_auth::ADMIN_LOGIN_PATH, auth::show_admin_login);
            route
                .post(admin_auth::ADMIN_LOGIN_PATH, auth::admin_login)
                .middleware(Throttle::per_minute(30));
            route
                .post("/panitia/auth/whatsapp/request", auth::request_admin_wa_login_otp)
                .middleware(Throttle::per_minute(10));
            route
                .post("/panitia/auth/whatsapp/verify", auth::verify_admin_wa_login_otp)
                .middleware(Throttle::per_minute(15));
            route.get("/panitia/lupa-sandi", auth::show_admin_forgot_password);
            route
                .post("/panitia/lupa-sandi/request", auth::request_admin_password_reset_otp)
                .middleware(Throttle::per_minute(10));
            route
                .post("/panitia/lupa-sandi/reset", auth::reset_admin_password_with_otp)
                .middleware(Throttle::per_minute(15));
        });

    route.middleware(Authenticate).group(|route| {
        route.post("/logout", auth::logout);
    });

    route.middleware((Authenticate, require_applicant_auth)).group(|route| {
        route.put("/preferences/theme", preferences::update);
        route
            .put("/preferences/last-view", preferences::update_last_view)
            .middleware(Throttle::per_minute(60));
        route
            .delete("/preferences/last-view", preferences::clear_last_view)
            .middleware(Throttle::per_minute(30));

        // Fase 4: Portal Calon Murid & Berkas Private (khusus peserta pemilik)
        route
            .with_head(Head::new().hidden_from_robots())
            .prefix("/portal")
            .group(|route| {
                route.get("/", applicant::portal::index);
                route.get("/profile", profile::show_applicant);
                route.put("/profile", profile::update_applicant);
                route.post("/profile/avatar", profile::upload_avatar_applicant);
                route.delete("/profile/avatar", profile::delete_avatar_applicant);
                route.get("/profile/avatar", profile::avatar_applicant);
                route.put("/profile/password", profile::update_password_applicant);
                route
                    .get("/notifications/feed", notifications::applicant_feed)
                    .middleware(Throttle::per_minute(120));
                route
                    .get("/notifications/stream", notifications::applicant_stream)
                    .middleware(Throttle::per_minute(60));
                route
                    .post("/notifications/read-all", notifications::applicant_mark_all_read)
                    .middleware(Throttle::per_minute(60));
                route
                    .post("/notifications/{id}/read", notifications::applicant_mark_read)
                    .middleware(Throttle::per_minute(120));
                route
                    .delete("/notifications/{id}", notifications::applicant_destroy)
                    .middleware(Throttle::per_minute(60));
                route.post("/registrations", applicant::portal::start);
                route.put(
                    "/registrations/{registration}/profile",
                    applicant::portal::update_profile,
                );
                route.post(
                    "/registrations/{registration}/documents/{requirement_id}",
                    applicant::portal::upload_document,
                );
                route.post(
                    "/registrations/{registration}/payment-proof",
                    applicant::portal::upload_payment_proof,
                );
                route.post("/registrations/{registration}/submit", applicant::portal::submit);
                route.post(
                    "/registrations/{registration}/reregister",
                    applicant::portal::confirm_reregistration,
                );
                route.get(
                    "/registrations/{registration}/card.pdf",
                    applicant::portal::download_card_pdf,
                );
                route.get(
                    "/registrations/{registration}/skl.pdf",
                    applicant::portal::download_skl_pdf,
                );
                route.get(
                    "/registrations/{registration}/form.pdf",
                    applicant::portal::download_form_pdf,
                );
                route.get(
                    "/registrations/{registration}/form-print",
                    applicant::portal::show_form_print,
                );
                route.get(
                    "/documents/{registration_document}",
                    applicant::portal::download_document,
                );
            });
    });

    route
        .with_head(Head::new().hidden_from_robots())
        .prefix("/admin")
        .middleware(require_admin_auth)
        .group(|route| {
            route.post("/logout", auth::admin_logout);
            route.put("/preferences/theme", preferences::update);
            route
                .put("/preferences/last-view", preferences::update_last_view)
                .middleware(Throttle::per_minute(60));
            route
                .delete("/preferences/last-view", preferences::clear_last_view)
                .middleware(Throttle::per_minute(30));
            route.get("/ganti-sandi-wajib", auth::show_admin_force_password_change);
            route.post("/ganti-sandi-wajib", auth::submit_admin_force_password_change);
            route.get("/profile", profile::show_admin);
            route.put("/profile", profile::update_admin);
            route.post("/profile/avatar", profile::upload_avatar_admin);
            route.delete("/profile/avatar", profile::delete_avatar_admin);
            route.get("/profile/avatar", profile::avatar_admin);
            route.put("/profile/password", profile::update_password_admin);
            route.get("/notifications", notifications::admin_index);
            route
                .get("/notifications/feed", notifications::admin_feed)
                .middleware(Throttle::per_minute(120));
            route
                .get("/notifications/stream", notifications::admin_stream)
                .middleware(Throttle::per_minute(60));
            route
                .post("/notifications/read-all", notifications::admin_mark_all_read)
                .middleware(Throttle::per_minute(60));
            route
                .post("/notifications/bulk-read", notifications::admin_bulk_read)
                .middleware(Throttle::per_minute(60));
            route
                .post("/notifications/bulk-delete", notifications::admin_bulk_delete)
                .middleware(Throttle::per_minute(60));
            route
                .post("/notifications/{id}/read", notifications::admin_mark_read)
                .middleware(Throttle::per_minute(120));
            route
                .delete("/notifications/{id}", notifications::admin_destroy)
                .middleware(Throttle::per_minute(60));

            route
                .get("/", admin::dashboard::index)
                .middleware(require_permission("dashboard.view"));

            // Fase 3: Master Tahun Ajaran & Gelombang
            route.middleware(require_permission("academic.manage")).group(|route| {
                route.get("/academic", admin::academic_years::index);
                route.post("/academic-years", admin::academic_years::store);
                route.put("/academic-years/{academic_year}", admin::academic_years::update);
                route.delete("/academic-years/{academic_year}", admin::academic_years::destroy);
                route.post("/waves", admin::admission_waves::store);
                route.put("/waves/{admission_wave}", admin::admission_waves::update);
                route.delete("/waves/{admission_wave}", admin::admission_waves::destroy);
            });

            // Fase 3: Master Jurusan / Peminatan
            route.middleware(require_permission("majors.manage")).group(|route| {
                route.get("/majors", admin::majors::index);
                route.post("/majors", admin::majors::store);
                route.put("/majors/{major}", admin::majors::update);
                route.delete("/majors/{major}", admin::majors::destroy);
            });

            // Fase 3: Master Jalur, Syarat Dokumen, Komponen Nilai & Matriks Kuota
            route.middleware(require_permission("tracks.manage")).group(|route| {
                route.get("/tracks", admin::tracks::index);
                route.post("/tracks", admin::tracks::store);
                route.put("/tracks/{admission_track}", admin::tracks::update);
                route.delete("/tracks/{admission_track}", admin::tracks::destroy);

                route.post(
                    "/tracks/{admission_track}/documents",
                    admin::track_configs::store_document,
                );
                route.put(
                    "/track-documents/{track_document_requirement}",
                    admin::track_configs::update_document,
                );
                route.delete(
                    "/track-documents/{track_document_requirement}",
                    admin::track_configs::destroy_document,
                );

                route.post("/tracks/{admission_track}/scoring", admin::track_configs::store_scoring);
                route.put(
                    "/track-scoring/{track_scoring_component}",
                    admin::track_configs::update_scoring,
                );
                route.delete(
                    "/track-scoring/{track_scoring_component}",
                    admin::track_configs::destroy_scoring,
                );

                route.get("/quotas", admin::track_configs::quotas_index);
                route.put("/quotas", admin::track_configs::sync_quotas);
            });

            // v1.2 & v1.8: Kelola Formulir Pendaftaran Dinamis & Kustomisasi Formulir
            route
                .middleware(require_permission("form_fields.manage"))
                .group(|route| {
                    route.get("/form-fields", admin::form_fields::index);
                    route.post("/form-fields", admin::form_fields::store);
                    route.put("/form-fields/settings", admin::form_fields::update_settings);
                    route.put("/form-fields/print-settings", admin::form_fields::update_print_settings);
                    route.post("/form-fields/print-assets", branding::upload_print_asset);
                    route.delete("/form-fields/print-assets/{slot}", branding::delete_print_asset);
                    route.get(
                        "/form-fields/blank-form.pdf",
                        admin::form_fields::download_blank_form_pdf,
                    );
                    route.get(
                        "/form-fields/blank-form-print",
                        admin::form_fields::show_blank_form_print,
                    );
                    route.post("/form-fields/reorder", admin::form_fields::reorder);
                    route.put("/form-fields/{form_field}", admin::form_fields::update);
                    route.delete("/form-fields/{form_field}", admin::form_fields::destroy);
                });

            // v1.2: Input Manual Siswa Baru oleh Panitia (register sebelum /registrations/{registration}!)
            route
                .middleware(require_permission("registrations.create"))
                .group(|route| {
                    route.get("/registrations/create", admin::manual_registrations::create);
                    route.post("/registrations", admin::manual_registrations::store);
                    route.post(
                        "/registrations/{registration}/documents/{requirement_id}",
                        admin::manual_registrations::upload_document,
                    );
                });

            // Fase 5: Verifikasi Pendaftar, Penilaian, Pembayaran Opsional, Seleksi & Daftar Ulang
            route
                .middleware(require_permission("registrations.view"))
                .group(|route| {
                    route.get("/accepted", admin::accepted::index);
                    route.get("/registrations", admin::registrations::index);
                    route.get(
                        "/registrations/blank-form.pdf",
                        admin::registrations::download_blank_form_pdf,
                    );
                    route.get(
                        "/registrations/blank-form-print",
                        admin::registrations::show_blank_form_print,
                    );
                    route.get("/registrations/{registration}", admin::registrations::show);
                    route.get(
                        "/registrations/{registration}/card.pdf",
                        admin::registrations::download_card_pdf,
                    );
                    route.get(
                        "/registrations/{registration}/skl.pdf",
                        admin::registrations::download_skl_pdf,
                    );
                    route.get(
                        "/registrations/{registration}/form.pdf",
                        admin::registrations::download_form_pdf,
                    );
                    route.get(
                        "/registrations/{registration}/form-print",
                        admin::registrations::show_form_print,
                    );
                    route.get(
                        "/documents/{registration_document}",
                        admin::registrations::download_document,
                    );
                });

            route
                .middleware(require_permission("registrations.verify"))
                .group(|route| {
                    route.put(
                        "/registration-documents/{registration_document}/verify",
                        admin::registrations::verify_document,
                    );
                    route.put(
                        "/registrations/{registration}/status",
                        admin::registrations::update_status,
                    );
                    route.post(
                        "/registrations/{registration}/reset-password",
                        admin::registrations::reset_applicant_password,
                    );
                    route.delete(
                        "/registrations/{registration}/draft",
                        admin::registrations::destroy_draft,
                    );
                });

            route
                .put(
                    "/registrations/{registration}/scores",
                    admin::registrations::save_scores,
                )
                .middleware(require_permission("scores.manage"));

            route.middleware(require_permission("payments.view")).group(|route| {
                route.get("/payments", admin::payments::index);
                route.get("/payments/{payment}/proof", admin::payments::download_proof);
            });

            route
                .put("/payments/{payment}/verify", admin::payments::verify)
                .middleware(require_permission("payments.verify"));

            route
                .middleware(require_permission("selection.simulate"))
                .group(|route| {
                    route.get("/selection", admin::selection::index);
                    route.post("/selection/simulate", admin::selection::simulate);
                });

            route
                .middleware(require_any_permission(&["registrations.verify", "selection.finalize"]))
                .group(|route| {
                    route.post("/registrations/bulk-accept", admin::registrations::bulk_accept);
                    route.post(
                        "/registrations/{registration}/accept",
                        admin::registrations::accept_direct,
                    );
                });

            route
                .middleware(require_permission("selection.finalize"))
                .group(|route| {
                    route.post("/selection/finalize", admin::selection::finalize);
                });

            route
                .middleware(require_permission("reregistrations.manage"))
                .group(|route| {
                    route.get("/reregistrations", admin::selection::reregistrations_index);
                    route.put(
                        "/reregistrations/{reregistration}/verify",
                        admin::selection::verify_reregistration,
                    );
                });

            // Fase 6: Laporan Excel (.xlsx) & Rekap Panitia PDF (100% Offline)
            route
                .middleware(require_permission("registrations.export"))
                .group(|route| {
                    route.get("/accepted/export.xlsx", admin::accepted::export_xlsx);
                    route.get("/accepted/export.pdf", admin::accepted::export_pdf);
                    route.get("/reports", admin::reports::index);
                    route.get("/reports/export.xlsx", admin::reports::export_xlsx);
                    route.get("/reports/recap.pdf", admin::reports::export_recap_pdf);
                });

            // Fase 2: Sistem & RBAC
            route.middleware(require_permission("admins.manage")).group(|route| {
                route.get("/admins", admin::admins::index);
                route.post("/admins", admin::admins::store);
                route.put("/admins/{user}", admin::admins::update);
                route.post(
                    "/admins/{user}/reset-password-default",
                    admin::admins::reset_password_default,
                );
                route.delete("/admins/{user}", admin::admins::destroy);
            });

            route.middleware(require_permission("rbac.manage")).group(|route| {
                route.get("/roles", admin::roles::index);
                route.post("/roles", admin::roles::store);
                route.put("/roles/{role}", admin::roles::update);
                route.delete("/roles/{role}", admin::roles::destroy);
            });

            route.middleware(require_permission("settings.manage")).group(|route| {
                route.get("/settings", admin::settings::edit);
                route.put("/settings", admin::settings::update);
                route.post("/settings/logos", branding::upload_logo);
                route.delete("/settings/logos/{kind}", branding::delete_logo);
                route.post("/settings/openwa-test", admin::settings::test_openwa);
                route.put(
                    "/settings/openwa-templates/{notification_template}",
                    admin::settings::update_template,
                );
            });

            // v1.2 & v1.3: Kelola Halaman Portal Publik (CMS, Hero Slider & Banner Informasi)
            route.middleware(require_permission("portal.manage")).group(|route| {
                route.get("/portal-manager", admin::portal_content::edit);
                route.put("/portal-manager", admin::portal_content::update);
                route.post("/portal-manager/banner", admin::portal_content::upload_banner);
                route.delete("/portal-manager/banner", admin::portal_content::delete_banner);
                route.post("/portal-manager/fonts", branding::upload_portal_font);
                route.delete("/portal-manager/fonts/{slot}", branding::delete_portal_font);
                route.post("/portal-manager/og-image", branding::upload_og_image);
                route.delete("/portal-manager/og-image", branding::delete_og_image);

                route.post("/portal-manager/slides", admin::portal_content::store_slide);
                route.put(
                    "/portal-manager/slides/{portal_slide}",
                    admin::portal_content::update_slide,
                );
                route.delete(
                    "/portal-manager/slides/{portal_slide}",
                    admin::portal_content::destroy_slide,
                );
                route.post(
                    "/portal-manager/slides/{portal_slide}/image",
                    admin::portal_content::upload_slide_image,
                );
                route.delete(
                    "/portal-manager/slides/{portal_slide}/image",
                    admin::portal_content::delete_slide_image,
                );

                route.post("/portal-manager/banners", admin::portal_content::store_banner);
                route.put(
                    "/portal-manager/banners/{portal_banner}",
                    admin::portal_content::update_banner,
                );
                route.delete(
                    "/portal-manager/banners/{portal_banner}",
                    admin::portal_content::destroy_banner,
                );
                route.post(
                    "/portal-manager/banners/{portal_banner}/image",
                    admin::portal_content::upload_banner_image,
                );
                route.delete(
                    "/portal-manager/banners/{portal_banner}/image",
                    admin::portal_content::delete_banner_image,
                );
            });

            route
                .get("/audit-logs", admin::audit_logs::index)
                .middleware(require_permission("audit.view"));

            route.middleware(require_permission("audit.delete")).group(|route| {
                route.post("/audit-logs/bulk-delete", admin::audit_logs::bulk_destroy);
                route.post("/audit-logs/purge", admin::audit_logs::purge);
                route.delete("/audit-logs/{audit_log}", admin::audit_logs::destroy);
            });

            route.middleware(require_permission("backups.manage")).group(|route| {
                route.get("/backups", admin::backups::index);
                route
                    .post("/backups", admin::backups::store)
                    .middleware(Throttle::per_minute(10));
                route.post("/backups/upload", admin::backups::upload).middleware((
                    LimitUploads::megabytes(55),
                    Timeout::after(120.seconds()),
                    Throttle::per_minute(10),
                ));
                route
                    .post("/backups/upload-restore", admin::backups::upload_and_restore)
                    .middleware((
                        LimitUploads::megabytes(55),
                        Timeout::after(180.seconds()),
                        Throttle::per_minute(5),
                    ));
                route.put("/backups/schedule", admin::backups::update_schedule);
                route.get("/backups/{filename}/download", admin::backups::download);
                route
                    .post("/backups/{filename}/restore", admin::backups::restore)
                    .middleware((Timeout::after(180.seconds()), Throttle::per_minute(5)));
                route.delete("/backups/{filename}", admin::backups::destroy);
            });
        });

    route.fallback(async || laravel::abort(404));
}
