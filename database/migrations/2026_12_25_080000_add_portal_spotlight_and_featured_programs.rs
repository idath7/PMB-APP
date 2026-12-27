use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("portal_contents", |table| {
            table.boolean("show_spotlight_info_section").default(true);
            table
                .string("spotlight_flow_title")
                .length(120)
                .default("Alur Pendaftaran");
            table.jsonb("spotlight_flow_steps_json").nullable();
            table
                .string("spotlight_notes_title")
                .length(120)
                .default("Materi Observasi:");
            table.jsonb("spotlight_notes_items_json").nullable();
            table
                .string("spotlight_periods_title")
                .length(120)
                .default("Periode Pendaftaran");
            table.jsonb("spotlight_periods_json").nullable();
            table.boolean("show_featured_programs_section").default(true);
            table
                .string("featured_programs_title")
                .length(120)
                .default("Program Unggulan");
            table
                .string("featured_programs_subtitle")
                .length(240)
                .nullable();
            table.jsonb("featured_programs_json").nullable();
        })
        .await
}
