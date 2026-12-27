use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("portal_contents", |table| {
            table
                .string("portal_font_family")
                .length(48)
                .default("open-sans");
            table
                .string("portal_font_scale")
                .length(16)
                .default("normal");
            table
                .string("stats_card_style")
                .length(16)
                .default("colorful");
            table.boolean("show_quota_capacity").default(true);
            table.boolean("topbar_enabled").default(true);
            table.string("topbar_whatsapp").length(32).nullable();
            table.string("topbar_email").length(150).nullable();
            table.jsonb("social_links_json").nullable();
            table.boolean("navbar_autohide").default(true);
            table.boolean("show_timeline_section").default(true);
            table
                .string("timeline_section_title")
                .length(160)
                .default("Linimasa Pelaksanaan SPMB");
            table.jsonb("timeline_items_json").nullable();
            table.boolean("helpdesk_enabled").default(true);
            table
                .string("helpdesk_title")
                .length(120)
                .default("Helpdesk Panitia SPMB");
            table.string("helpdesk_subtitle").length(200).nullable();
            table.string("helpdesk_whatsapp").length(32).nullable();
            table.string("helpdesk_prefill_message").length(300).nullable();
        })
        .await
}
